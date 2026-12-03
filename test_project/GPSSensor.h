// File: GPSSensor.h
// ★ FIX: float → double cho lat/lon (precision ~1cm thay vì ~11m)
#ifndef GPS_SENSOR_H
#define GPS_SENSOR_H

#include <TinyGPSPlus.h>
#include <HardwareSerial.h>

// Fix cũ hơn mức này (ms) bị coi là mất sóng
#define GPS_MAX_AGE_MS 5000

class GPSSensor {
private:
  TinyGPSPlus gps;
  HardwareSerial gpsSerial;
  double latitude;   // ★ double: ~15 chữ số → ~1cm precision
  double longitude;  // ★ double: ~15 chữ số → ~1cm precision
  float speedKmH;

public:
  GPSSensor() : gpsSerial(2), latitude(0.0), longitude(0.0), speedKmH(0.0) {}

  void begin() {
    // NEO-6M mặc định 9600 baud. RX ESP32 = 16, TX ESP32 = 17
    gpsSerial.begin(9600, SERIAL_8N1, 16, 17);
    Serial.println("GPS NEO-6M: OK (Serial2 - RX:16, TX:17)");
  }

  // Phải được gọi liên tục trong loop()
  void update() {
    while (gpsSerial.available() > 0) {
      gps.encode(gpsSerial.read());
    }

    if (gps.location.isUpdated() && gps.location.isValid()) {
      latitude = gps.location.lat();
      longitude = gps.location.lng();
    }
    if (gps.speed.isUpdated() && gps.speed.isValid()) {
      speedKmH = gps.speed.kmph();
    }
  }

  // Hợp lệ = có fix và fix còn mới (tự về false khi mất sóng)
  bool hasValidLocation() {
    return gps.location.isValid() && gps.location.age() < GPS_MAX_AGE_MS;
  }

  double getLatitude() { return latitude; }     // ★ double thay vì float
  double getLongitude() { return longitude; }    // ★ double thay vì float
  float getSpeed() { return hasValidLocation() ? speedKmH : 0.0; }
  int getSatellites() { return gps.satellites.isValid() ? gps.satellites.value() : 0; }
};

#endif
