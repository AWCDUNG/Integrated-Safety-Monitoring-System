// File: HttpManager.h
// Gửi HTTP trong FreeRTOS task riêng (Core 0) -> loop() Core 1 không bị chặn.
// Tối ưu tốc độ & độ ổn định 4G:
// - Tái sử dụng kết nối TCP Keep-Alive + TCP_NODELAY (bỏ bắt tay TCP lặp lại)
// - Đọc sạch body phản hồi & tự reset socket cứng khi lỗi hoặc sau 50 gói (chống treo trên 4G)
// - Hàng đợi ưu tiên: gói khẩn cấp (lửa/va đập) đẩy lên đầu, gói thường tự bỏ mẫu cũ tồn đọng
// - Chủ động gọi WiFi.reconnect() trên Core 0 nếu mất sóng Wi-Fi/4G kéo dài
#ifndef HTTP_MANAGER_H
#define HTTP_MANAGER_H

#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClient.h>
#include <string.h>
#include "secrets.h"

#define HTTP_CONNECT_TIMEOUT_MS  3000   // Timeout bắt tay TCP (ms)
#define HTTP_TIMEOUT_MS          3500   // Timeout đọc phản hồi HTTP (ms)
#define HTTP_MAX_RETRIES         2      // Số lần thử lại khi POST thất bại
#define HTTP_RETRY_DELAY_MS      350    // Nghỉ ngắn trước khi mở lại socket mới (ms)
#define HTTP_REUSE_MAX_REQUESTS  50     // Tự làm mới socket sạch sau 50 gói (tránh NAT timeout 4G)
#define WIFI_RECONNECT_COOLDOWN  10000  // Chu kỳ gọi WiFi.reconnect() khi mất mạng (ms)
#define HTTP_QUEUE_SIZE          12     // Bộ đệm vòng (đủ gọn RAM, ưu tiên dữ liệu mới nhất)
#define HTTP_PAYLOAD_SIZE        1024
#define HTTP_ENDPOINT_SIZE       48

struct HttpJob {
  char endpoint[HTTP_ENDPOINT_SIZE];
  char payload[HTTP_PAYLOAD_SIZE];
  bool urgent;
};

class HttpManager {
private:
  QueueHandle_t queue = nullptr;
  WiFiClient netClient;
  HTTPClient http;
  uint16_t reuseCount = 0;
  unsigned long lastWifiReconnectMs = 0;

  static void taskEntry(void* param) {
    static_cast<HttpManager*>(param)->taskLoop();
  }

  String buildUrl(const char* endpoint) {
    String base = String(SERVER_URL);
    base.trim();
    while (base.endsWith("/")) {
      base.remove(base.length() - 1);
    }
    return base + String(endpoint);
  }

  // Đóng sạch socket TCP để tránh treo half-open khi mạng 4G đổi trạm phát
  void resetConnection() {
    http.setReuse(false);
    http.end();
    netClient.stop();
    reuseCount = 0;
  }

  bool postNow(const char* endpoint, const char* payload) {
    String url = buildUrl(endpoint);
    bool isPlainHttp = url.startsWith("http://");

    for (int attempt = 1; attempt <= HTTP_MAX_RETRIES; attempt++) {
      if (WiFi.status() != WL_CONNECTED) {
        resetConnection();
        return false;
      }

      unsigned long t0 = millis();
      http.setReuse(true);
      http.setConnectTimeout(HTTP_CONNECT_TIMEOUT_MS);
      http.setTimeout(HTTP_TIMEOUT_MS);

      bool begun = isPlainHttp ? http.begin(netClient, url) : http.begin(url);
      if (!begun) {
        Serial.println("[HTTP] LOI khoi tao URL");
        resetConnection();
        return false;
      }

      if (isPlainHttp) {
        netClient.setNoDelay(true); // Tắt Nagle để gói JSON nhỏ bay đi tức thì
      }

      http.addHeader("Content-Type", "application/json");
      http.addHeader("X-API-Key", DEVICE_API_KEY_STR);
      http.addHeader("Connection", "keep-alive");

      int code = http.POST((uint8_t*)payload, strlen(payload));
      // Luôn đọc sạch response body (~94B) để giữ luồng TCP đồng bộ khi reuse
      String body = (code > 0) ? http.getString() : "";
      unsigned long elapsed = millis() - t0;

      if (code == 200 || code == 201) {
        uint16_t seq = ++reuseCount;
        http.end(); // Giữ socket mở vì setReuse(true)
        if (reuseCount >= HTTP_REUSE_MAX_REQUESTS) {
          resetConnection();
        }

        Serial.print("[HTTP] OK ");
        Serial.print(endpoint);
        Serial.print(" (");
        Serial.print(code);
        Serial.print(", ");
        Serial.print(elapsed);
        Serial.print("ms, #");
        Serial.print(seq);
        Serial.println(")");
        return true;
      }

      Serial.print("[HTTP] LOI ");
      Serial.print(url);
      Serial.print(" (Code: ");
      Serial.print(code);
      if (code <= 0) {
        Serial.print(" - ");
        Serial.print(http.errorToString(code));
      } else if (body.length() > 0) {
        Serial.print(" - ");
        Serial.print(body.substring(0, 120));
      }
      Serial.println(")");

      // Reset cứng socket hỏng trước khi thử lại bằng kết nối mới
      resetConnection();

      if (attempt < HTTP_MAX_RETRIES) {
        vTaskDelay(pdMS_TO_TICKS(HTTP_RETRY_DELAY_MS));
      }
    }
    return false;
  }

  void ensureWiFiAlive() {
    if (WiFi.status() == WL_CONNECTED) return;
    resetConnection();
    unsigned long now = millis();
    if (now - lastWifiReconnectMs >= WIFI_RECONNECT_COOLDOWN) {
      lastWifiReconnectMs = now;
      Serial.println("[HTTP] Mat WiFi -> tu dong ket noi lai...");
      WiFi.reconnect();
    }
  }

  void taskLoop() {
    HttpJob job;
    for (;;) {
      // Chờ gói tối đa 2 giây để vẫn kiểm tra được trạng thái Wi-Fi định kỳ
      if (xQueueReceive(queue, &job, pdMS_TO_TICKS(2000)) == pdTRUE) {
        // Nếu gói thường đang bị tồn đọng do mạng chập chờn, bỏ bớt gói cũ để đẩy mẫu mới nhất lên Web ngay
        while (!job.urgent && uxQueueMessagesWaiting(queue) > 0) {
          HttpJob newer;
          if (xQueueReceive(queue, &newer, 0) != pdTRUE) break;
          job = newer;
          if (job.urgent) break;
        }

        if (WiFi.status() == WL_CONNECTED) {
          postNow(job.endpoint, job.payload);
        } else {
          ensureWiFiAlive();
        }
      } else {
        ensureWiFiAlive();
      }
    }
  }

public:
  // Gọi 1 lần trong setup()
  void begin() {
    queue = xQueueCreate(HTTP_QUEUE_SIZE, sizeof(HttpJob));
    Serial.print("[HTTP] Muc tieu server (Keep-Alive): ");
    Serial.println(buildUrl("/api/device-data"));
    xTaskCreatePinnedToCore(taskEntry, "http_task", 10240, this, 1, nullptr, 0);
  }

  // Không chặn. Gói urgent (lửa/va đập) được ưu tiên chèn lên đầu hàng đợi.
  void enqueue(const char* endpoint, const char* jsonPayload, bool urgent = false) {
    if (!queue) return;
    HttpJob job;
    strlcpy(job.endpoint, endpoint, sizeof(job.endpoint));
    strlcpy(job.payload, jsonPayload, sizeof(job.payload));
    job.urgent = urgent;

    if (urgent) {
      if (xQueueSendToFront(queue, &job, 0) != pdTRUE) {
        HttpJob dropped;
        xQueueReceive(queue, &dropped, 0);
        xQueueSendToFront(queue, &job, 0);
      }
      return;
    }

    if (xQueueSend(queue, &job, 0) != pdTRUE) {
      HttpJob dropped;
      xQueueReceive(queue, &dropped, 0);
      xQueueSend(queue, &job, 0);
    }
  }
};

#endif
