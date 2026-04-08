#include <Wire.h>

// PIN DEFINITIONS
#define I2C_SDA 26
#define I2C_SCL 27
#define MPU_ADDR 0x68

void i2cWrite(byte reg, byte data) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);
  Wire.write(data);
  Wire.endTransmission();
}

void setup() {
  Serial.begin(115200);
  while (!Serial)
    ; // Wait for serial

  Serial.println("\n--- MPU6050 TEST START ---");

  // Init I2C
  Wire.begin(I2C_SDA, I2C_SCL);

  // Wake MPU
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x6B); // PWR_MGMT_1
  Wire.write(0);    // Wake up
  byte error = Wire.endTransmission();

  if (error == 0) {
    Serial.println("✅ MPU6050 Found!");
  } else {
    Serial.printf("❌ MPU6050 NOT Found at 0x68 (Error: %d)\n", error);
    Serial.println("Starting I2C Scanner to find any device...");

    int nDevices = 0;
    for (byte address = 1; address < 127; address++) {
      Wire.beginTransmission(address);
      if (Wire.endTransmission() == 0) {
        Serial.printf("Found I2C device at address: 0x%02X\n", address);
        nDevices++;
      }
    }

    if (nDevices == 0)
      Serial.println("No I2C devices found. Check SDA/SCL wiring!");
    else
      Serial.println("Scan done.");

    while (1)
      delay(1000); // Stop here
  }
}

void loop() {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x3B); // Starting register for Accel Readings
  Wire.endTransmission(false);
  Wire.requestFrom(MPU_ADDR, 6, true);

  if (Wire.available() >= 6) {
    int16_t rawX = (Wire.read() << 8 | Wire.read());
    int16_t rawY = (Wire.read() << 8 | Wire.read());
    int16_t rawZ = (Wire.read() << 8 | Wire.read());

    // Convert to G-Force (Default range +/- 2g)
    float ax = rawX / 16384.0;
    float ay = rawY / 16384.0;
    float az = rawZ / 16384.0;

    Serial.printf("X: %.2f | Y: %.2f | Z: %.2f  ", ax, ay, az);

    // Check Logic from Production Firmware
    // "Moved" if Z-axis is weak (tilted) or massive acceleration
    if (az < 0.8) {
      Serial.println("status: [ MOVED/TILTED ] <---");
    } else {
      Serial.println("status: [ OK ]");
    }
  } else {
    Serial.println("Read Error");
  }

  delay(500);
}
