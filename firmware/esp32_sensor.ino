#include <WiFi.h>
#include <HTTPClient.h>

// -------------------------------------------------------------------------
// CONFIGURATION
// -------------------------------------------------------------------------

// 1. WiFi Credentials
const char* ssid     = "YOUR_WIFI_NAME";
const char* password = "YOUR_WIFI_PASSWORD";

// 2. Supabase Settings
// Replace <PROJECT_REF> with your actual project ID (e.g., lhyxuuomjusjmkycuwuh)
const char* serverUrl = "https://<PROJECT_REF>.supabase.co/rest/v1/sensor_readings";
const char* apiKey    = "YOUR_SUPABASE_ANON_KEY";

// 3. Device Configuration
// This ID MUST match a valid 'id' in your 'flood_sensors' table!
const char* deviceId  = "SENSOR-001"; 

// -------------------------------------------------------------------------

void setup() {
  Serial.begin(115200);
  
  // Connect to WiFi
  WiFi.begin(ssid, password);
  Serial.println("Connecting to WiFi");
  while(WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("");
  Serial.print("Connected to WiFi network with IP Address: ");
  Serial.println(WiFi.localIP());
}

void loop() {
  // Check WiFi connection status
  if(WiFi.status()== WL_CONNECTED){
    HTTPClient http;

    // Begin connection
    http.begin(serverUrl);

    // Set Headers
    http.addHeader("Content-Type", "application/json");
    http.addHeader("apikey", apiKey);
    http.addHeader("Authorization", String("Bearer ") + apiKey);

    // Simulate Data
    float waterLevel = random(10, 95);  // Random flood level %
    float batteryLevel = 98.5;

    /* 
     * Construct JSON Payload Manually (No ArduinoJson library needed)
     * Format: {"node_id": "SENSOR-001", "water_level": 45.2, "battery_level": 98.5}
     */
    String jsonPayload = "{";
    jsonPayload += "\"node_id\":\"" + String(deviceId) + "\",";
    jsonPayload += "\"water_level\":" + String(waterLevel) + ",";
    jsonPayload += "\"battery_level\":" + String(batteryLevel);
    jsonPayload += "}";

    Serial.print("Sending Payload: ");
    Serial.println(jsonPayload);

    // Send HTTP POST request
    int httpResponseCode = http.POST(jsonPayload);

    if (httpResponseCode > 0) {
      String response = http.getString();
      Serial.print("HTTP Response code: ");
      Serial.println(httpResponseCode);
      Serial.println(response);
    }
    else {
      Serial.print("Error on sending POST: ");
      Serial.println(httpResponseCode);
    }

    // Free resources
    http.end();
  }
  else {
    Serial.println("WiFi Disconnected");
  }

  // Wait 5 seconds before next reading
  delay(5000);
}
