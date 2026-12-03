// File: DHTSensor.h
#ifndef DHT_SENSOR_H
#define DHT_SENSOR_H

#include <Arduino.h>
#include <DHT.h>

#define DHTPIN 5
#define DHTTYPE DHT11
#define DHT_MIN_INTERVAL_MS 2000   // DHT11 chỉ nên đọc tối đa 1 lần / 1-2s
#define DHT_MAX_FAILS 5            // Lỗi liên tiếp quá số này -> trả NAN

class DHTSensor {
private:
  DHT dht;
  float temp, hum;
  unsigned long lastRead;
  bool everRead;
  int fails;

public:
  DHTSensor() : dht(DHTPIN, DHTTYPE), temp(NAN), hum(NAN),
                lastRead(0), everRead(false), fails(0) {}

  void begin() { dht.begin(); }

  // Gọi liên tục trong loop(): tự giới hạn tần suất đọc thật
  void update() {
    unsigned long now = millis();
    if (everRead && (now - lastRead) < DHT_MIN_INTERVAL_MS) return;
    everRead = true;
    lastRead = now;

    float t = dht.readTemperature();
    float h = dht.readHumidity();
    if (!isnan(t) && !isnan(h)) {
      temp = t;
      hum = h;
      fails = 0;
    } else if (++fails >= DHT_MAX_FAILS) {
      temp = NAN;
      hum = NAN;
    }
  }

  // --- Các getter dùng giá trị đã cache (không đọc lại cảm biến) ---
  float getTemperature() { return temp; }
  float getHumidity() { return hum; }

  float getHeatIndex() {
    if (isnan(temp) || isnan(hum)) return NAN;
    return dht.computeHeatIndex(temp, hum, false); // false = Celsius
  }

  // Điểm sương (°C) – Magnus-Tetens
  float getDewPoint() {
    if (isnan(temp) || isnan(hum) || hum <= 0) return NAN;
    float a = 17.27;
    float b = 237.7;
    float alpha = (a * temp) / (b + temp) + log(hum / 100.0);
    return (b * alpha) / (a - alpha);
  }

  // Áp suất hơi nước bão hòa (hPa)
  float getSaturationVaporPressure() {
    if (isnan(temp)) return NAN;
    return 6.1078 * pow(10.0, (7.5 * temp) / (237.3 + temp));
  }

  // Áp suất hơi nước thực tế (hPa)
  float getActualVaporPressure() {
    float svp = getSaturationVaporPressure();
    if (isnan(svp) || isnan(hum)) return NAN;
    return svp * (hum / 100.0);
  }

  // Độ ẩm tuyệt đối (g/m³)
  float getAbsoluteHumidity() {
    if (isnan(temp) || isnan(hum)) return NAN;
    return (6.112 * exp((17.67 * temp) / (temp + 243.5)) * hum * 2.1674) / (273.15 + temp);
  }

  // Phân loại mức thoải mái dựa trên Heat Index
  const char* getComfortLevel() {
    float hi = getHeatIndex();
    if (isnan(hi)) return "N/A";
    if (hi < 27.0) return "Thoai mai";
    if (hi < 32.0) return "Than trong";
    if (hi < 41.0) return "Nguy hiem";
    if (hi < 54.0) return "Rat nguy hiem";
    return "CUC KY NGUY HIEM";
  }
};
#endif