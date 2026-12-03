// File: MQ7Sensor.h
// ⚠️ MQ-7 đo CO chuẩn cần chu kỳ gia nhiệt 5V (60s) / 1.4V (90s) điều khiển bằng
// transistor/MOSFET. File này CHƯA có phần điều khiển heater; nếu heater cấp 5V
// liên tục, số ppm chỉ mang tính tham khảo.
#ifndef MQ7_SENSOR_H
#define MQ7_SENSOR_H
#include <Arduino.h>

#define MQ7_AO_PIN 32
#define MQ7_DO_PIN 33

// --- Cấu hình phần cứng (CHỈNH THEO MẠCH CỦA BẠN) ---
#define MQ7_VCC 5.0
// ★ QUAN TRỌNG: MQ-7 AO output lên tới 5V nhưng ESP32 ADC chỉ chịu 3.3V!
// Nếu dùng cầu chia áp 10k/10k: đặt = 2.0
// Nếu CHƯA có cầu chia: PHẢI thêm ngay hoặc sẽ hỏng GPIO ESP32!
#define MQ7_ADC_DIVIDER 2.0
#define MQ7_ADC_SAMPLES 16

#define MQ7_RL_VALUE 10.0
#define MQ7_R0_CLEAN 27.0
#define MQ7_R0_DEFAULT 10.0

// Đường cong CO (log-log)
#define MQ7_CO_CURVE_A -1.525
#define MQ7_CO_CURVE_B 1.994

class MQ7Sensor {
private:
  float r0;
  int raw;

  int readAvg() {
    long sum = 0;
    for (int i = 0; i < MQ7_ADC_SAMPLES; i++) sum += analogRead(MQ7_AO_PIN);
    return sum / MQ7_ADC_SAMPLES;
  }

public:
  MQ7Sensor() : r0(MQ7_R0_DEFAULT), raw(0) {}

  void begin() {
    pinMode(MQ7_AO_PIN, INPUT);
    pinMode(MQ7_DO_PIN, INPUT);
  }

  void update() { raw = readAvg(); }

  bool isCODetected() { return digitalRead(MQ7_DO_PIN) == LOW; }

  int getCOPercentage() { return map(raw, 0, 4095, 0, 100); }

  float getRs() {
    if (raw <= 0) return 999.99;
    float vout = (raw * 3.3 / 4095.0) * MQ7_ADC_DIVIDER;
    if (vout >= MQ7_VCC) return 0.01;
    return MQ7_RL_VALUE * (MQ7_VCC - vout) / vout;
  }

  float getRsR0Ratio() { return getRs() / r0; }

  float getCOPPM() {
    float ratio = getRsR0Ratio();
    if (ratio <= 0) return 2000;
    float ppm = pow(10.0, (log10(ratio) - MQ7_CO_CURVE_B) / MQ7_CO_CURVE_A);
    if (ppm < 0) return 0;
    if (ppm > 2000) return 2000;
    return ppm;
  }

  float getR0() { return r0; }

  void calibrate() {
    float sum = 0;
    const int N = 20;
    for (int i = 0; i < N; i++) {
      update();
      sum += getRs();
      delay(50);
    }
    float newR0 = (sum / N) / MQ7_R0_CLEAN;
    if (newR0 > 0.1) r0 = newR0;
    Serial.print("MQ-7 Calibrated R0 = "); Serial.print(r0); Serial.println(" kOhm");
  }

  // WHO & ngưỡng Web/Mobile: <35 ppm AN_TOAN | 35-99 CANH_BAO | >=100 NGUY_HIEM
  const char* getDangerLevel() {
    float ppm = getCOPPM();
    if (ppm < 35) return "AN_TOAN";
    if (ppm < 100) return "CANH_BAO";
    return "NGUY_HIEM";
  }
};
#endif