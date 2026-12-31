// File: MQ2Sensor.h
#ifndef MQ2_SENSOR_H
#define MQ2_SENSOR_H
#include <Arduino.h>

#define MQ2_AO_PIN 34
#define MQ2_DO_PIN 35

// --- Cấu hình phần cứng (CHỈNH THEO MẠCH CỦA BẠN) ---
// Điện áp cấp cho module MQ (thường 5V)
#define MQ2_VCC 5.0
// Hệ số cầu chia áp trước chân ADC: Vout_thực = V_ADC * MQ2_ADC_DIVIDER
// ★ QUAN TRỌNG: MQ-2 AO output lên tới 5V nhưng ESP32 ADC chỉ chịu 3.3V!
// Nếu dùng cầu chia áp 10k/10k: đặt = 2.0
// Nếu CHƯA có cầu chia: PHẢI thêm ngay hoặc sẽ hỏng GPIO ESP32!
#define MQ2_ADC_DIVIDER 2.0
#define MQ2_ADC_SAMPLES 16

// Điện trở tải trên module (kΩ)
#define MQ2_RL_VALUE 10.0
#define MQ2_R0_CLEAN 9.83   // Rs/R0 trong không khí sạch
#define MQ2_R0_DEFAULT 10.0

// Đường cong LPG (log-log)
#define MQ2_LPG_CURVE_A -2.68
#define MQ2_LPG_CURVE_B 2.30

class MQ2Sensor {
private:
  float r0;
  int raw;

  int readAvg() {
    long sum = 0;
    for (int i = 0; i < MQ2_ADC_SAMPLES; i++) sum += analogRead(MQ2_AO_PIN);
    return sum / MQ2_ADC_SAMPLES;
  }

public:
  MQ2Sensor() : r0(MQ2_R0_DEFAULT), raw(0) {}

  void begin() {
    pinMode(MQ2_AO_PIN, INPUT);
    pinMode(MQ2_DO_PIN, INPUT);
  }

  // Đọc ADC 1 lần (trung bình nhiều mẫu); các getter dùng chung kết quả
  void update() { raw = readAvg(); }

  bool isGasDetected() { return digitalRead(MQ2_DO_PIN) == LOW; }

  int getGasPercentage() { return map(raw, 0, 4095, 0, 100); }

  float getRs() {
    if (raw <= 0) return 999.99;
    float vout = (raw * 3.3 / 4095.0) * MQ2_ADC_DIVIDER;
    if (vout >= MQ2_VCC) return 0.01;
    return MQ2_RL_VALUE * (MQ2_VCC - vout) / vout;
  }

  float getRsR0Ratio() { return getRs() / r0; }

  float getPPM() {
    float ratio = getRsR0Ratio();
    if (ratio <= 0) return 10000;
    float ppm = pow(10.0, (log10(ratio) - MQ2_LPG_CURVE_B) / MQ2_LPG_CURVE_A);
    if (ppm < 0) return 0;
    if (ppm > 10000) return 10000;
    return ppm;
  }

  float getR0() { return r0; }

  // Hiệu chuẩn trong không khí SẠCH, sau khi đã warm-up đủ lâu
  void calibrate() {
    float sum = 0;
    const int N = 20;
    for (int i = 0; i < N; i++) {
      update();
      sum += getRs();
      delay(50);
    }
    float newR0 = (sum / N) / MQ2_R0_CLEAN;
    if (newR0 > 0.1) r0 = newR0;
    Serial.print("MQ-2 Calibrated R0 = "); Serial.print(r0); Serial.println(" kOhm");
  }

  // Khớp enum Backend & thresholds Web/Mobile: BINH_THUONG | CANH_BAO | NGUY_HIEM
  const char* getAlertLevel() {
    float ppm = getPPM();
    if (ppm < 300) return "BINH_THUONG";
    if (ppm < 1000) return "CANH_BAO";
    return "NGUY_HIEM";
  }
};
#endif