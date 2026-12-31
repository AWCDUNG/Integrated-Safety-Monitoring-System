// File: MQTTManager.h
#ifndef MQTT_MANAGER_H
#define MQTT_MANAGER_H

#include <WiFi.h>
#include <PubSubClient.h>
#include "secrets.h"

// Số lần thử kết nối WiFi (lúc boot) trước khi restart ESP32
#define WIFI_MAX_RETRIES 40
// Khoảng cách giữa 2 lần thử nối lại MQTT (ms) – không chặn loop()
#define MQTT_RETRY_MS 5000

class MQTTManager {
private:
  WiFiClient espClient;
  PubSubClient client;
  unsigned long lastAttempt = 0;
  bool everTried = false;

  void setupWiFi() {
    Serial.print("Ket noi WiFi: "); Serial.println(WIFI_SSID);
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    WiFi.persistent(false);   // Tránh ghi flash mỗi lần kết nối
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

    int retries = 0;
    while (WiFi.status() != WL_CONNECTED) {
      delay(500);
      Serial.print(".");
      if (++retries >= WIFI_MAX_RETRIES) {
        Serial.println("\nWiFi FAILED! Restarting...");
        delay(2000);
        ESP.restart();
      }
    }
    Serial.print("\nWiFi OK! IP: "); Serial.println(WiFi.localIP());
  }

  void tryConnect() {
    String clientId = "ESP32_Container_" + String(random(0xffff), HEX);
    bool ok;
    if (strlen(MQTT_USER) > 0) ok = client.connect(clientId.c_str(), MQTT_USER, MQTT_PASS);
    else                       ok = client.connect(clientId.c_str());

    if (ok) {
      Serial.println("[MQTT] OK");
    } else {
      Serial.print("[MQTT] Fail, rc="); Serial.println(client.state());
    }
  }

public:
  MQTTManager() : client(espClient) {}

  void begin() {
    setupWiFi();
    randomSeed(esp_random());   // ★ Seed ngẫu nhiên thật — tránh trùng client ID sau restart
    client.setServer(MQTT_SERVER, MQTT_PORT);
    client.setBufferSize(1280);
    client.setSocketTimeout(2);   // connect() không treo quá lâu
  }

  // Không chặn: mỗi MQTT_RETRY_MS chỉ thử nối lại 1 lần
  void maintainConnection() {
    if (WiFi.status() != WL_CONNECTED) return;

    if (!client.connected()) {
      unsigned long now = millis();
      if (!everTried || (now - lastAttempt) >= MQTT_RETRY_MS) {
        everTried = true;
        lastAttempt = now;
        tryConnect();
      }
    } else {
      client.loop();
    }
  }

  bool isConnected() { return client.connected(); }

  String getLocalIP() { return WiFi.localIP().toString(); }

  void publish(const char* topic, const char* payload) {
    if (client.connected()) {
      client.publish(topic, payload);
    }
  }

  // Retained message (lưu ý: PubSubClient chỉ publish ở QoS 0)
  void publishRetained(const char* topic, const char* payload) {
    if (client.connected()) {
      client.publish(topic, payload, true);  // retained = true
    }
  }
};

#endif