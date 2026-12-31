// File: MPU6050Sensor.h
#ifndef MPU6050_SENSOR_H
#define MPU6050_SENSOR_H

#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <math.h>

// Ngưỡng va đập (m/s²) – gia tốc tổng vượt mức này = shock
#define SHOCK_THRESHOLD 15.0
// Ngưỡng gyro bất thường (rad/s)
#define GYRO_THRESHOLD 3.0
// Giữ cờ shock (ms) để không bị lọt giữa 2 lần gửi (> HTTP_INTERVAL_IDLE_MS = 3500ms)
#define SHOCK_HOLD_MS 4500

class MPU6050Sensor {
private:
  Adafruit_MPU6050 mpu;
  bool ok;

  float accelX, accelY, accelZ;   // m/s²
  float gyroX, gyroY, gyroZ;      // rad/s
  float roll, pitch;              // độ
  float chipTemp;                 // °C

  unsigned long lastShockMs;
  bool shockEver;

public:
  MPU6050Sensor() : ok(false), accelX(0), accelY(0), accelZ(0),
                    gyroX(0), gyroY(0), gyroZ(0),
                    roll(0), pitch(0), chipTemp(0),
                    lastShockMs(0), shockEver(false) {}

  bool begin() {
    Wire.begin(21, 22);
    ok = mpu.begin();
    if (!ok) return false;
    mpu.setAccelerometerRange(MPU6050_RANGE_8_G);
    mpu.setGyroRange(MPU6050_RANGE_500_DEG);
    mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);
    return true;
  }

  // Gọi liên tục trong loop() để bắt được va đập
  void readData() {
    if (!ok) return;

    sensors_event_t a, g, temp;
    mpu.getEvent(&a, &g, &temp);

    accelX = a.acceleration.x;
    accelY = a.acceleration.y;
    accelZ = a.acceleration.z;
    gyroX = g.gyro.x;
    gyroY = g.gyro.y;
    gyroZ = g.gyro.z;
    chipTemp = temp.temperature;

    roll = atan2(accelY, accelZ) * 180.0 / PI;
    pitch = atan2(-accelX, sqrt(accelY * accelY + accelZ * accelZ)) * 180.0 / PI;

    // Latch va đập
    if (getTotalAcceleration() > SHOCK_THRESHOLD) {
      lastShockMs = millis();
      shockEver = true;
    }
  }

  bool isOK() { return ok; }

  float getAccelX() { return accelX; }
  float getAccelY() { return accelY; }
  float getAccelZ() { return accelZ; }

  float getGyroX() { return gyroX; }
  float getGyroY() { return gyroY; }
  float getGyroZ() { return gyroZ; }

  float getGyroDegX() { return gyroX * 180.0 / PI; }
  float getGyroDegY() { return gyroY * 180.0 / PI; }
  float getGyroDegZ() { return gyroZ * 180.0 / PI; }

  float getRoll() { return roll; }
  float getPitch() { return pitch; }
  float getChipTemperature() { return chipTemp; }

  float getTotalAcceleration() {
    return sqrt(accelX * accelX + accelY * accelY + accelZ * accelZ);
  }

  float getTotalGyro() {
    return sqrt(gyroX * gyroX + gyroY * gyroY + gyroZ * gyroZ);
  }

  float getTiltAngle() {
    return sqrt(roll * roll + pitch * pitch);
  }

  // Va đập trong SHOCK_HOLD_MS gần nhất (đã latch)
  bool isShockDetected() {
    return shockEver && (millis() - lastShockMs) < SHOCK_HOLD_MS;
  }

  bool isAbnormalVibration() {
    return getTotalGyro() > GYRO_THRESHOLD;
  }

  // Khớp enum Backend & Web/Mobile StatusBadge: ON_DINH | RUNG_NHE | VA_DAP | Di chuyen
  const char* getMotionStatus() {
    float totalAccel = getTotalAcceleration();
    float totalGyro = getTotalGyro();
    if (isShockDetected()) return "VA_DAP";
    if (totalGyro > 0.5) return "RUNG_NHE";
    if (fabs(totalAccel - 9.81) > 1.5) return "Di chuyen";
    return "ON_DINH";
  }
};
#endif