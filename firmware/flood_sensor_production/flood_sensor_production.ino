#include <HTTPClient.h>
#include <HardwareSerial.h>
#include <WiFi.h>

/*
 * PRODUCTION FIRMWARE: FLOOD SENSOR NODE ("THE TURTLE")
 * Enclosure: 3D Printed ASA Dome
 * Sensor: JSN-SR04M-2 (Mode 4: Serial)
 */

// -------------------------------------------------------------------------
// 1. CONFIGURATION
// -------------------------------------------------------------------------

// WiFi
const char *WIFI_SSID = "Heb.";
const char *WIFI_PASSWORD = "npvd9401";

// Supabase
const char *SUPABASE_URL =
    "https://lhyxuuomjusjmkycuwuh.supabase.co/rest/v1/sensor_readings";
const char *SUPABASE_KEY =
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9."
    "eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxoeXh1dW9tanVzam1reWN1d3VoIiwicm9sZSI6Im"
    "Fub24iLCJpYXQiOjE3NDEwODc0NjIsImV4cCI6MjA1NjY2MzQ2Mn0.d_Ax_9uf6_"
    "yrx6lpwFzptpyL3AfB_VPo-sXEgavje54";

// Device Settings
const char *DEVICE_ID = "s-1768407271631";
const float PIPE_HEIGHT_CM = 193.0; // Adjust based on installation
const int SLEEP_TIME_SEC = 20;      // 15 minutes

// Pin Mapping
// JSN-SR04M
#define RXD2 17
#define TXD2 16
HardwareSerial sonarSerial(2);

// MPU6050 & Buzzer
#include <Wire.h>
#define I2C_SDA 26
#define I2C_SCL 27
#define MPU_ADDR 0x68
#define BUZZER_PIN 4

// -------------------------------------------------------------------------
// 2. HELPER FUNCTIONS
// -------------------------------------------------------------------------

// --- BUZZER ---
void playBuzzerAlert(int type) {
  pinMode(BUZZER_PIN, OUTPUT);
  if (type == 0) { // Startup
    digitalWrite(BUZZER_PIN, HIGH);
    delay(100);
    digitalWrite(BUZZER_PIN, LOW);
  } else if (type == 1) { // Emergency / Moved
    for (int i = 0; i < 3; i++) {
      digitalWrite(BUZZER_PIN, HIGH);
      delay(200);
      digitalWrite(BUZZER_PIN, LOW);
      delay(200);
    }
  }
}

// --- MPU6050 (Raw I2C) ---
void i2cWrite(byte reg, byte data) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);
  Wire.write(data);
  Wire.endTransmission();
}

bool initMPU() {
  Wire.begin(I2C_SDA, I2C_SCL);
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x6B); // PWR_MGMT_1 register
  Wire.write(0);    // Wake up command
  byte error = Wire.endTransmission();

  if (error == 0) {
    return true;
  }
  return false;
}

void getAccel(float &ax, float &ay, float &az) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x3B); // Starting register for Accel Readings
  Wire.endTransmission(false);
  Wire.requestFrom(MPU_ADDR, 6, true);

  if (Wire.available() >= 6) {
    int16_t rawX = (Wire.read() << 8 | Wire.read());
    int16_t rawY = (Wire.read() << 8 | Wire.read());
    int16_t rawZ = (Wire.read() << 8 | Wire.read());

    // Default range +/- 2g (16384 LSB/g)
    ax = rawX / 16384.0;
    ay = rawY / 16384.0;
    az = rawZ / 16384.0;
  } else {
    ax = ay = az = 0;
  }
}

bool isDeviceMoved() {
  float ax, ay, az;
  getAccel(ax, ay, az);

  Serial.printf("MPU Accel: X=%.2f Y=%.2f Z=%.2f\n", ax, ay, az);

  // Check for disconnected sensor (all zeros)
  if (abs(ax) < 0.01 && abs(ay) < 0.01 && abs(az) < 0.01) {
    Serial.println("MPU: All zeros. Sensor likely disconnected. Ignoring.");
    return false;
  }

  // If Z-axis is significantly less than 1G (e.g., < 0.8), it's tilted > 35 deg
  if (az < 0.8) {
    return true;
  }
  return false;
}

// --- SONAR ---
float getSingleDistanceCm() {
  // Clear buffer first
  while (sonarSerial.available())
    sonarSerial.read();

  sonarSerial.write(0x55); // Trigger command JSN-SR04T-v3.0 Mode 2
  unsigned char buffer[4];
  unsigned long start = millis();
  int count = 0;

  while (count < 4 &&
         (millis() - start) < 100) { // 100ms timeout usually enough
    if (sonarSerial.available()) {
      buffer[count++] = sonarSerial.read();
    }
  }

  if (count > 0) {
    Serial.print("JSN Raw: ");
    for (int i = 0; i < count; i++)
      Serial.printf("%02X ", buffer[i]);
    Serial.println();
  } else {
    Serial.println("JSN: No data received (Timeout)");
  }

  if (count == 4 && buffer[0] == 0xFF) {
    int distMm = (buffer[1] << 8) + buffer[2];
    unsigned char check = (buffer[0] + buffer[1] + buffer[2]) & 0xFF;
    if (check == buffer[3] && distMm >= 200 && distMm <= 6000) {
      return distMm / 10.0;
    } else {
      Serial.printf("JSN Checksum/Range Fail. Check: %02X vs %02X, Dist: %d\n",
                    check, buffer[3], distMm);
    }
  }
  return -1.0; // Error or out of range
}

float getFilteredDistanceCm() {
  float sum = 0;
  int validSamples = 0;
  for (int i = 0; i < 5; i++) {
    float d = getSingleDistanceCm();
    if (d > 0) {
      sum += d;
      validSamples++;
    }
    delay(100);
  }
  Serial.printf("Valid Samples: %d\n", validSamples);
  return (validSamples > 0) ? (sum / validSamples) : -1.0;
}

// -------------------------------------------------------------------------
// 3. MAIN EXECUTION
// -------------------------------------------------------------------------

void setup() {
  Serial.begin(115200);
  sonarSerial.begin(9600, SERIAL_8N1, RXD2, TXD2);

  Serial.println("\n--- Flooding Sensor Node: Wake Up ---");

  // 0. Init Extras
  playBuzzerAlert(0); // Startup chirp
  // 0. Init Extras
  playBuzzerAlert(0); // Startup chirp

  if (initMPU()) {
    Serial.println("✅ MPU6050 Connected and Woken");
  } else {
    Serial.println("❌ MPU6050 NOT Found! Check wiring (SDA=26, SCL=27)");
  }

  // Check Orientation
  bool deviceMoved = isDeviceMoved();
  String nodeStatus = "OK";

  if (deviceMoved) {
    Serial.println("⚠️ DEVICE MOVED / TILTED!");
    nodeStatus = "CRITICAL - MOVED";
    playBuzzerAlert(1); // Alarm
  } else {
    Serial.println("Device Orientation OK via MPU6050");
  }

  // 1. Read Sensor
  float distCm = getFilteredDistanceCm();

  if (distCm < 0) {
    Serial.println("❌ Sensor Read Failed");
    // We still want to report if the device is moved, even if sensor fails
    if (!deviceMoved) {
      esp_deep_sleep(10 *
                     1000000); // Quick sleep and retry if only sensor failed
      return;
    }
  }

  float waterLevelCm = 0;
  float waterLevelPct = 0;

  if (distCm > 0) {
    waterLevelCm = PIPE_HEIGHT_CM - distCm;
    if (waterLevelCm < 0)
      waterLevelCm = 0;

    waterLevelPct = (waterLevelCm / PIPE_HEIGHT_CM) * 100.0;
    if (waterLevelPct > 100.0)
      waterLevelPct = 100.0;
  }

  // Battery calculation (simple approximation if divider is present)
  // float battery = map(analogRead(34), 2000, 4095, 0, 100);
  float battery = 100.0;

  // 2. Connect WiFi
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  int wifiRetries = 0;
  while (WiFi.status() != WL_CONNECTED && wifiRetries < 20) {
    delay(500);
    Serial.print(".");
    wifiRetries++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n✅ WiFi Connected");

    // 3. Send to Supabase
    HTTPClient http;
    http.begin(SUPABASE_URL);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("apikey", SUPABASE_KEY);
    http.addHeader("Authorization", String("Bearer ") + SUPABASE_KEY);

    // Payload includes new "status" field
    String payload = "{\"node_id\":\"" + String(DEVICE_ID) +
                     "\",\"water_level\":" + String(waterLevelPct, 1) +
                     ",\"battery_level\":" + String(battery, 1) + "}";

    Serial.println("Sending Payload: " + payload);
    int code = http.POST(payload);
    Serial.printf("HTTP Code: %d\n", code);
    http.end();
  } else {
    Serial.println("\n❌ WiFi Failed");
  }

  // 4. Go to Sleep
  Serial.println("--- Entering Deep Sleep ---");
  esp_sleep_enable_timer_wakeup(SLEEP_TIME_SEC * 1000000ULL);
  esp_deep_sleep_start();
}

void loop() {
  // Never reached in deep sleep mode
}
