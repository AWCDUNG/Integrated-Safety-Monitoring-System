// File: LightSensor.h
#ifndef LIGHT_SENSOR_H
#define LIGHT_SENSOR_H

#include <Arduino.h>

#define LIGHT_AO_PIN 36 // Chân đo phần trăm cường độ sáng
#define LIGHT_DO_PIN 4  // Chân phát hiện rò rỉ sáng

// Hằng số hiệu chuẩn LDR
#define LDR_RL_VALUE 10.0   // Điện trở tải trên module (kΩ)
#define LDR_GAMMA 0.7       // Hệ số gamma LDR (từ datasheet)
#define LDR_R10LUX 15.0     // Điện trở LDR ở 10 Lux (kΩ)

class LightSensor {
private:
  int raw;  // ★ Cache ADC value — tránh đọc nhiều lần

public:
  LightSensor() : raw(0) {}

  void begin() {
    pinMode(LIGHT_AO_PIN, INPUT);
    pinMode(LIGHT_DO_PIN, INPUT_PULLUP);
    Serial.println("Cam bien Anh sang (LDR) da khoi tao!");
  }

  // ★ Đọc ADC 1 lần, các getter dùng chung kết quả (giống MQ sensors)
  void update() {
    raw = analogRead(LIGHT_AO_PIN);
  }

  // Đọc mức trạng thái rò rỉ sáng
  bool isLightLeakDetected() {
    return digitalRead(LIGHT_DO_PIN) == LOW;
  }

  // Tính phần trăm cường độ sáng (0% = Tối om, 100% = Sáng rực)
  int getLightIntensityPercent() {
    // Mạch quang trở thường có điện trở giảm khi có ánh sáng (Raw nhỏ dần)
    int intensity = map(raw, 4095, 0, 0, 100);
    if (intensity < 0) return 0;
    if (intensity > 100) return 100;
    return intensity;
  }

  // Ước lượng điện trở LDR hiện tại (kΩ)
  float getEstimatedResistance() {
    if (raw == 0) return 999.99; // Tối hoàn toàn, R rất lớn
    float voltage = (raw * 3.3) / 4095.0;
    return LDR_RL_VALUE * (3.3 - voltage) / voltage;
  }

  // Ước lượng Lux
  float getEstimatedLux() {
    float rLDR = getEstimatedResistance();
    if (rLDR <= 0) return 99999.0;
    float lux = 10.0 * pow(LDR_R10LUX / rLDR, 1.0 / LDR_GAMMA);
    if (lux < 0) return 0;
    if (lux > 100000) return 100000;
    return lux;
  }
};

#endif
