/*
 * JSN-SR04M-2 Ultrasonic Sensor - DEBUG VERSION
 * MODE 4: Serial Low Power (47kΩ on R27)
 *
 * WIRING - TRY BOTH CONFIGURATIONS:
 *
 * Config A (Original):     Config B (Swapped):
 *   GPIO 16 -> ECHO          GPIO 16 -> TRIG
 *   GPIO 17 -> TRIG          GPIO 17 -> ECHO
 */

#include <HardwareSerial.h>

// -------------------------------------------------------------------------
// TRY SWAPPING THESE IF NOT WORKING!
// -------------------------------------------------------------------------
#define RXD2 17 // ESP32 receives FROM sensor
#define TXD2 16 // ESP32 sends TO sensor

HardwareSerial sonarSerial(2);

// Mode 4 command
#define TRIGGER_CMD 0x01

// Pipe config
const float PIPE_HEIGHT_CM = 100.0;

unsigned char dataBuffer[4];

void setup() {
  Serial.begin(115200);
  sonarSerial.begin(9600, SERIAL_8N1, RXD2, TXD2);

  Serial.println("==========================================");
  Serial.println("  JSN-SR04M-2 DEBUG MODE                  ");
  Serial.println("  Mode 4 (47kΩ resistor)                  ");
  Serial.println("==========================================");
  Serial.println();
  Serial.println("Current wiring:");
  Serial.print("  RX (GPIO ");
  Serial.print(RXD2);
  Serial.println(") <- Sensor TX");
  Serial.print("  TX (GPIO ");
  Serial.print(TXD2);
  Serial.println(") -> Sensor RX");
  Serial.println();
  Serial.println("If no readings, swap GPIO 16 <-> GPIO 17 wires!");
  Serial.println();

  delay(1000);
}

void loop() {
  Serial.println("--- Sending trigger command 0x01 ---");

  // Clear buffer
  int cleared = 0;
  while (sonarSerial.available()) {
    sonarSerial.read();
    cleared++;
  }
  if (cleared > 0) {
    Serial.print("Cleared ");
    Serial.print(cleared);
    Serial.println(" old bytes");
  }

  // Send trigger
  sonarSerial.write(TRIGGER_CMD);
  Serial.println("Sent 0x01, waiting for response...");

  // Wait for response
  unsigned long startTime = millis();
  int bytesReceived = 0;

  while (bytesReceived < 4 && (millis() - startTime) < 500) {
    if (sonarSerial.available()) {
      dataBuffer[bytesReceived] = sonarSerial.read();
      Serial.print("  Byte ");
      Serial.print(bytesReceived);
      Serial.print(": 0x");
      Serial.println(dataBuffer[bytesReceived], HEX);
      bytesReceived++;
    }
  }

  Serial.print("Received ");
  Serial.print(bytesReceived);
  Serial.println(" bytes");

  // Analyze response
  if (bytesReceived == 0) {
    Serial.println("❌ NO RESPONSE - Check:");
    Serial.println("   1. Sensor powered? (5V to VCC)");
    Serial.println("   2. 47k resistor soldered on R27?");
    Serial.println("   3. Try swapping GPIO 16 and 17 wires");
  } else if (bytesReceived < 4) {
    Serial.println("❌ PARTIAL RESPONSE - Communication issue");
    Serial.println("   Try swapping TX/RX wires");
  } else if (dataBuffer[0] != 0xFF) {
    Serial.print("❌ BAD HEADER: Expected 0xFF, got 0x");
    Serial.println(dataBuffer[0], HEX);
  } else {
    // Valid response!
    int distanceMm = (dataBuffer[1] << 8) + dataBuffer[2];
    unsigned char checksum =
        (dataBuffer[0] + dataBuffer[1] + dataBuffer[2]) & 0xFF;

    if (checksum != dataBuffer[3]) {
      Serial.println("❌ CHECKSUM ERROR");
    } else if (distanceMm < 200 || distanceMm > 6000) {
      Serial.print("⚠️ OUT OF RANGE: ");
      Serial.print(distanceMm);
      Serial.println(" mm");
      Serial.println("   (Valid: 200-6000mm)");
    } else {
      float distanceCm = distanceMm / 10.0;
      float waterLevel = PIPE_HEIGHT_CM - distanceCm;
      if (waterLevel < 0)
        waterLevel = 0;

      Serial.println("✅ SUCCESS!");
      Serial.print("   Distance: ");
      Serial.print(distanceCm, 1);
      Serial.println(" cm");
      Serial.print("   Water level: ");
      Serial.print(waterLevel, 1);
      Serial.println(" cm");
    }
  }

  Serial.println();
  delay(3000);
}
