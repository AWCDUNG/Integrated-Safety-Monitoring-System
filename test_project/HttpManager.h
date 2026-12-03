// File: HttpManager.h
// Gửi HTTP trong FreeRTOS task riêng (core 0) -> loop() không bị chặn,
// GPS/MPU không mất dữ liệu khi mạng chậm.
#ifndef HTTP_MANAGER_H
#define HTTP_MANAGER_H

#include <HTTPClient.h>
#include <WiFi.h>
#include "secrets.h"

#define HTTP_TIMEOUT_MS    5000   // Timeout mỗi request (ms)
#define HTTP_MAX_RETRIES   2      // Số lần thử lại khi POST thất bại
#define HTTP_PAYLOAD_SIZE  1024
#define HTTP_ENDPOINT_SIZE 48

struct HttpJob {
  char endpoint[HTTP_ENDPOINT_SIZE];
  char payload[HTTP_PAYLOAD_SIZE];
};

class HttpManager {
private:
  QueueHandle_t queue = nullptr;

  static void taskEntry(void* param) {
    static_cast<HttpManager*>(param)->taskLoop();
  }

  bool postNow(const char* endpoint, const char* payload) {
    for (int attempt = 1; attempt <= HTTP_MAX_RETRIES; attempt++) {
      HTTPClient http;
      String url = String(SERVER_URL) + endpoint;

      http.begin(url);
      http.setTimeout(HTTP_TIMEOUT_MS);
      http.addHeader("Content-Type", "application/json");
      http.addHeader("X-API-Key", DEVICE_API_KEY_STR);

      int code = http.POST(payload);
      http.end();

      if (code == 200 || code == 201) {
        Serial.print("[HTTP] OK "); Serial.println(endpoint);
        return true;
      }

      Serial.print("[HTTP] LOI "); Serial.print(endpoint);
      Serial.print(" (Code: "); Serial.print(code); Serial.println(")");

      if (attempt < HTTP_MAX_RETRIES) vTaskDelay(pdMS_TO_TICKS(1000));
    }
    return false;
  }

  void taskLoop() {
    HttpJob job;
    for (;;) {
      if (xQueueReceive(queue, &job, portMAX_DELAY) == pdTRUE) {
        if (WiFi.status() == WL_CONNECTED) {
          postNow(job.endpoint, job.payload);
        } else {
          Serial.println("[HTTP] Bo qua: WiFi chua ket noi");
        }
      }
    }
  }

public:
  // Gọi 1 lần trong setup()
  void begin() {
    queue = xQueueCreate(1, sizeof(HttpJob));
    xTaskCreatePinnedToCore(taskEntry, "http_task", 10240, this, 1, nullptr, 0);
  }

  // Không chặn. Hàng đợi 1 phần tử: gói mới ghi đè gói cũ chưa gửi kịp.
  void enqueue(const char* endpoint, const char* jsonPayload) {
    if (!queue) return;
    HttpJob job;
    strlcpy(job.endpoint, endpoint, sizeof(job.endpoint));
    strlcpy(job.payload, jsonPayload, sizeof(job.payload));
    xQueueOverwrite(queue, &job);
  }
};

#endif