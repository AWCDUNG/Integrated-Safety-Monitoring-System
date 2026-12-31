// File: FlameSensor.h
// Chỉ dùng chân DO (GPIO 25, digital) -> không phụ thuộc ADC2/WiFi.
// Không cần nối chân AO.
#ifndef FLAME_SENSOR_H
#define FLAME_SENSOR_H
#include <Arduino.h>

#define FLAME_DO_PIN 25

#define FLAME_DEBOUNCE_SAMPLES 5   // Đọc nhiều mẫu, đa số LOW = có lửa

class FlameSensor {
private:
  bool fireDigital = false;

public:
  void begin() {
    pinMode(FLAME_DO_PIN, INPUT_PULLUP);
  }

  // Đọc 1 lần, các getter dùng chung kết quả
  void update() {
    int lowCount = 0;
    for (int i = 0; i < FLAME_DEBOUNCE_SAMPLES; i++) {
      if (digitalRead(FLAME_DO_PIN) == LOW) lowCount++;
    }
    fireDigital = (lowCount > FLAME_DEBOUNCE_SAMPLES / 2);
  }

  bool isFireDetected() { return fireDigital; }

  // Không còn AO: trả 100 khi có lửa, 0 khi không (giữ tương thích JSON/backend)
  int getFireIntensityPercent() { return fireDigital ? 100 : 0; }

  const char* getEstimatedDistance() {
    return fireDigital ? "Co lua (khong do duoc khoang cach)" : "Khong phat hien";
  }

  const char* getWavelengthBand() { return "IR 760-1100nm"; }

  int getDetectionAngle() { return 60; }

  // Khớp enum Backend & Web SecurityPage: THAP | CAO
  const char* getFireRiskLevel() {
    return fireDigital ? "CAO" : "THAP";
  }
};
#endif