// File: final.ino
// ESP32 Sensor Hub – Container Monitoring System
// Giám sát an toàn xe container đa kênh (MQTT + HTTP)

#include <ArduinoJson.h>
#include <math.h>
#include <esp_task_wdt.h>    // ★ Watchdog Timer — restart nếu treo
#include "secrets.h"
#include "DHTSensor.h"
#include "MPU6050Sensor.h"
#include "MQ2Sensor.h"
#include "MQ7Sensor.h"
#include "FlameSensor.h"
#include "LightSensor.h"
#include "GPSSensor.h"
#include "MQTTManager.h"
#include "HttpManager.h"

DHTSensor dht;
MPU6050Sensor mpu;
MQ2Sensor mq2;
MQ7Sensor mq7;
FlameSensor flame;
LightSensor lightSensor;
GPSSensor myGps;

MQTTManager mqtt;
HttpManager http;

const char* TOPIC_DATA = "xe_tai_cua_toi/sensors/data";
const char* DEVICE_ID  = DEVICE_ID_STR;

// Tắt gửi MQTT mặc định vì Backend/Web/Mobile đang nhận dữ liệu qua HTTP → Socket.IO
// (đặt = 1 nếu triển khai MQTT Broker riêng có TLS và Backend MQTT Subscriber)
#define ENABLE_MQTT 0

// Thời gian làm nóng MQ trước khi hiệu chuẩn (ms). Càng lâu càng chính xác
// (MQ lần đầu cần hàng giờ). Hiệu chuẩn phải làm trong không khí sạch.
#define MQ_WARMUP_MS 60000

// Chu kỳ đọc ADC các cảm biến MQ / Flame (ms)
#define SLOW_SENSOR_INTERVAL 200

unsigned long lastMqttTime = 0;
const long MQTT_INTERVAL = 3000;

unsigned long lastHttpTime = 0;
// Nhịp gửi thích ứng: 2s khi xe di chuyển/rung/cảnh báo, 3.5s khi đứng yên ổn định
const unsigned long HTTP_INTERVAL_MOVING_MS = 2000;
const unsigned long HTTP_INTERVAL_IDLE_MS   = 3500;
const unsigned long IMMEDIATE_ALERT_DEBOUNCE_MS = 1000;

static inline float round2(float v) {
  if (isnan(v) || isinf(v)) return v;
  return roundf(v * 100.0f) / 100.0f;
}

unsigned long lastSlowTime = 0;
bool prevFlameState = false;
bool prevShockState = false;
bool urgentPending = false;

void updateSensors(unsigned long now) {
  mpu.readData();      // liên tục: bắt va đập
  myGps.update();      // liên tục: tránh tràn buffer UART
  dht.update();        // tự giới hạn 1 lần / 2s

  if (now - lastSlowTime >= SLOW_SENSOR_INTERVAL) {
    lastSlowTime = now;
    mq2.update();
    mq7.update();
    flame.update();
    lightSensor.update();  // ★ Cache ADC 1 lần — tránh double-read
  }
}

void setup() {
  Serial.begin(115200);
  delay(1000);

  Serial.println("==========================================");
  Serial.println("   CONTAINER MONITORING SYSTEM - ESP32    ");
  Serial.println("==========================================");

  dht.begin();
  bool mpuOK = mpu.begin();
  mq2.begin();
  mq7.begin();
  flame.begin();
  lightSensor.begin();
  myGps.begin();

  Serial.print("MPU6050: "); Serial.println(mpuOK ? "OK" : "LOI!");

  // Kết nối mạng trước, tắt Wi-Fi Modem Sleep để giảm độ trễ ping 4G/hotspot
  mqtt.begin();
  WiFi.setSleep(false);
  http.begin();
  Serial.print("\nESP32 IP   : "); Serial.println(mqtt.getLocalIP());
  Serial.print("Device ID  : "); Serial.println(DEVICE_ID);
  Serial.print("Server HTTP: "); Serial.println(SERVER_URL);

  Serial.println("Warm-up MQ sensors...");
  unsigned long start = millis();
  while (millis() - start < MQ_WARMUP_MS) {
    myGps.update();
#if ENABLE_MQTT
    mqtt.maintainConnection();
#endif
    delay(5);
  }
  mq2.calibrate();
  mq7.calibrate();

  // ★ Watchdog Timer: restart ESP32 nếu loop() không phản hồi trong 30 giây
  // Phòng trường hợp I2C hang, WiFi deadlock, hoặc bug vô hạn
  esp_task_wdt_config_t wdt_config = {
    .timeout_ms = 30000,          // 30 giây timeout
    .idle_core_mask = 0,          // Không giám sát idle task
    .trigger_panic = true         // Restart ESP32 khi timeout
  };
  esp_task_wdt_init(&wdt_config);
  esp_task_wdt_add(NULL);         // Thêm task hiện tại (loop) vào WDT

  Serial.println("He thong san sang!\n");
}

void loop() {
  esp_task_wdt_reset();   // ★ Feed watchdog mỗi vòng loop
#if ENABLE_MQTT
  mqtt.maintainConnection();
#endif

  unsigned long now = millis();
  updateSensors(now);

  // =========================================================================
  // LUỒNG 1: SERIAL MONITOR (+ MQTT nếu bật ENABLE_MQTT=1) (MỖI 3 GIÂY)
  // =========================================================================
  if (now - lastMqttTime >= MQTT_INTERVAL) {
    lastMqttTime = now;

    float temp = dht.getTemperature();
    float hum = dht.getHumidity();
    float dewPoint = dht.getDewPoint();

    Serial.println("\n##############################################");
    Serial.println("#       GIAM SAT CONTAINER REALTIME         #");
    Serial.println("##############################################");

    Serial.println("\n--- [1] MOI TRUONG CONTAINER ---");
    if (!isnan(temp) && !isnan(hum)) {
      Serial.print("  Nhiet do       : "); Serial.print(temp, 1); Serial.println(" *C");
      Serial.print("  Do am          : "); Serial.print(hum, 1); Serial.println(" %RH");
      Serial.print("  Diem suong     : "); Serial.print(dewPoint, 1); Serial.println(" *C");
    } else {
      Serial.println("  LOI: Khong doc duoc DHT11!");
    }

    Serial.println("\n--- [2] NGHIENG & VA DAP ---");
    Serial.print("  Roll  (X)      : "); Serial.print(mpu.getRoll(), 2); Serial.println(" *");
    Serial.print("  Pitch (Y)      : "); Serial.print(mpu.getPitch(), 2); Serial.println(" *");
    Serial.print("  Goc nghieng    : "); Serial.print(mpu.getTiltAngle(), 2); Serial.println(" *");
    Serial.print("  Va dap         : "); Serial.println(mpu.isShockDetected() ? "CO VA DAP!" : "Khong");
    Serial.print("  Rung lac       : "); Serial.println(mpu.isAbnormalVibration() ? "CO RUNG!" : "Khong");
    Serial.print("  Trang thai     : "); Serial.println(mpu.getMotionStatus());

    Serial.println("\n--- [3] KHI GAS (LPG/CH4) ---");
    Serial.print("  Nong do        : "); Serial.print(mq2.getGasPercentage()); Serial.println(" %");
    Serial.print("  PPM uoc luong  : "); Serial.print(mq2.getPPM(), 1); Serial.println(" ppm");
    Serial.print("  Phat hien      : "); Serial.println(mq2.isGasDetected() ? "RO RI GAS!" : "Binh thuong");
    Serial.print("  Muc canh bao   : "); Serial.println(mq2.getAlertLevel());

    Serial.println("\n--- [4] KHI DOC CO ---");
    Serial.print("  Nong do        : "); Serial.print(mq7.getCOPercentage()); Serial.println(" %");
    Serial.print("  CO PPM         : "); Serial.print(mq7.getCOPPM(), 1); Serial.println(" ppm");
    Serial.print("  Phat hien      : "); Serial.println(mq7.isCODetected() ? "CO KHI DOC!" : "Binh thuong");
    Serial.print("  Muc nguy hiem  : "); Serial.println(mq7.getDangerLevel());

    Serial.println("\n--- [5] PHAT HIEN LUA ---");
    Serial.print("  Cuong do       : "); Serial.print(flame.getFireIntensityPercent()); Serial.println(" %");
    Serial.print("  Phat hien      : "); Serial.println(flame.isFireDetected() ? "PHAT HIEN LUA!" : "Khong");
    Serial.print("  Khoang cach    : "); Serial.println(flame.getEstimatedDistance());
    Serial.print("  Muc rui ro     : "); Serial.println(flame.getFireRiskLevel());

    Serial.println("\n--- [6] AN NINH CUA CONTAINER ---");
    Serial.print("  Anh sang       : "); Serial.print(lightSensor.getLightIntensityPercent()); Serial.println(" %");
    Serial.print("  Trang thai cua : "); Serial.println(lightSensor.isLightLeakDetected() ? "CUA MO!" : "Cua dong");

    Serial.println("\n--- [7] DINH VI GPS ---");
    if (myGps.hasValidLocation()) {
      Serial.print("  Toa do         : "); Serial.print(myGps.getLatitude(), 6); Serial.print(", "); Serial.println(myGps.getLongitude(), 6);
      Serial.print("  Toc do         : "); Serial.print(myGps.getSpeed()); Serial.println(" km/h");
      Serial.print("  So ve tinh     : "); Serial.println(myGps.getSatellites());
    } else {
      Serial.println("  Dang tim ve tinh (Vui long mang ra ngoai troi)...");
    }
#if ENABLE_MQTT
    Serial.print("  MQTT           : "); Serial.println(mqtt.isConnected() ? "OK" : "Mat ket noi");
    Serial.println("==============================================\n");

    // --- JSON MQTT ---
    JsonDocument docMqtt;

    // ★ Thêm deviceId + timestamp cho MQTT (trước đây chỉ HTTP có)
    docMqtt["deviceId"] = DEVICE_ID;
    docMqtt["timestamp"] = millis();

    // ★ FIX: Gửi null thay vì 0.0 khi sensor lỗi
    if (isnan(temp)) docMqtt["temperatureIndoor"] = (char*)NULL;
    else docMqtt["temperatureIndoor"] = temp;
    if (isnan(hum)) docMqtt["humidity"] = (char*)NULL;
    else docMqtt["humidity"] = hum;
    if (isnan(dewPoint)) docMqtt["dewPoint"] = (char*)NULL;
    else docMqtt["dewPoint"] = dewPoint;

    docMqtt["tiltAngle"] = mpu.getTiltAngle();
    docMqtt["shockDetected"] = mpu.isShockDetected();
    docMqtt["vibration"] = mpu.isAbnormalVibration();

    docMqtt["lpgGas"] = mq2.getGasPercentage();
    docMqtt["mq2_ppm"] = mq2.getPPM();
    docMqtt["mq2_alert"] = mq2.getAlertLevel();

    docMqtt["coGas"] = mq7.getCOPercentage();
    docMqtt["mq7_ppm"] = mq7.getCOPPM();
    docMqtt["mq7_danger"] = mq7.getDangerLevel();

    docMqtt["flameDetected"] = flame.isFireDetected();
    docMqtt["fireRisk"] = flame.getFireRiskLevel();

    docMqtt["lightIntensity"] = lightSensor.getLightIntensityPercent();
    docMqtt["lightLeakDetected"] = lightSensor.isLightLeakDetected();

    docMqtt["latitude"] = myGps.getLatitude();
    docMqtt["longitude"] = myGps.getLongitude();
    docMqtt["speed"] = myGps.getSpeed();
    docMqtt["isValid"] = myGps.hasValidLocation();  // ★ Thống nhất: isValid (trước đây là gpsValid)

    char mqttJson[1024];
    serializeJson(docMqtt, mqttJson, sizeof(mqttJson));
    mqtt.publish(TOPIC_DATA, mqttJson);
#else
    Serial.println("  MQTT           : Tat (dung HTTP -> Socket.IO)");
    Serial.println("==============================================\n");
#endif
  }

  // =========================================================================
  // LUỒNG 2: HTTP -> AWS / BACKEND (THÍCH ỨNG 2s–3.5s, KHẨN CẤP LỬA/VA ĐẬP <=1s)
  // =========================================================================
  bool flameNow = flame.isFireDetected();
  bool shockNow = mpu.isShockDetected();
  bool lightLeakNow = lightSensor.isLightLeakDetected();
  bool vibrationNow = mpu.isAbnormalVibration();
  bool gpsValidNow = myGps.hasValidLocation();
  float speedNow = myGps.getSpeed();

  if ((flameNow && !prevFlameState) || (shockNow && !prevShockState)) {
    urgentPending = true;
  }
  prevFlameState = flameNow;
  prevShockState = shockNow;

  bool isActiveOrAlert =
    (gpsValidNow && speedNow >= 3.0f) ||
    vibrationNow ||
    flameNow ||
    shockNow ||
    lightLeakNow ||
    mq2.isGasDetected() ||
    mq7.isCODetected();

  unsigned long targetInterval = isActiveOrAlert ? HTTP_INTERVAL_MOVING_MS : HTTP_INTERVAL_IDLE_MS;
  bool scheduledDue = (now - lastHttpTime >= targetInterval);
  bool urgentDue = urgentPending && (now - lastHttpTime >= IMMEDIATE_ALERT_DEBOUNCE_MS);

  if (scheduledDue || urgentDue) {
    lastHttpTime = now;
    urgentPending = false;

    float temp = dht.getTemperature();
    float hum = dht.getHumidity();
    float dewPoint = dht.getDewPoint();

    JsonDocument doc;

    doc["deviceId"] = DEVICE_ID;

    // ★ FIX: Gửi null thay vì 0.0 khi sensor lỗi, làm tròn 2 chữ số cho JSON gọn hơn
    if (isnan(temp)) doc["temperatureIndoor"] = (char*)NULL;
    else doc["temperatureIndoor"] = round2(temp);
    if (isnan(hum)) doc["humidity"] = (char*)NULL;
    else doc["humidity"] = round2(hum);
    if (isnan(dewPoint)) doc["dewPoint"] = (char*)NULL;
    else doc["dewPoint"] = round2(dewPoint);

    // KHÍ GAS (MQ2 + MQ7)
    doc["lpgGas"]     = mq2.getGasPercentage();
    doc["mq2_ppm"]    = round2(mq2.getPPM());
    doc["mq2_alert"]  = mq2.getAlertLevel();
    doc["coGas"]      = mq7.getCOPercentage();
    doc["mq7_ppm"]    = round2(mq7.getCOPPM());
    doc["mq7_danger"] = mq7.getDangerLevel();

    // AN NINH (Flame + Light)
    doc["flameIntensity"]    = flame.getFireIntensityPercent();
    doc["flameDetected"]     = flameNow;
    doc["fireRisk"]          = flame.getFireRiskLevel();
    doc["lightIntensity"]    = lightSensor.getLightIntensityPercent();
    doc["lightLeakDetected"] = lightLeakNow;

    // CHUYỂN ĐỘNG (MPU6050)
    doc["roll"]           = round2(mpu.getRoll());
    doc["pitch"]          = round2(mpu.getPitch());
    doc["tiltAngle"]      = round2(mpu.getTiltAngle());
    doc["shockDetected"]  = shockNow;
    doc["vibration"]      = vibrationNow;
    doc["motionStatus"]   = mpu.getMotionStatus();

    // GPS (NEO-6M — giữ nguyên double ~1cm cho lat/lng)
    doc["latitude"]  = myGps.getLatitude();
    doc["longitude"] = myGps.getLongitude();
    doc["speed"]     = round2(speedNow);
    doc["isValid"]   = gpsValidNow;

    char jsonPayload[HTTP_PAYLOAD_SIZE];
    serializeJson(doc, jsonPayload, sizeof(jsonPayload));

    Serial.println(urgentDue
      ? ">> [KHAN CAP] Day du lieu bao dong tuc thi qua HTTP..."
      : ">> Dua du lieu vao hang doi HTTP (gui nen)...");
    http.enqueue("/api/device-data", jsonPayload, urgentDue);
  }
}
