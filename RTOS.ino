#include <SPI.h>
#include <MFRC522.h>
#include <WiFi.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <ESP32Servo.h>

// Pin definitions for RC522 modules and gate servos
#define RST_PIN1   2
#define SS_PIN1    5
#define RST_PIN2   4
#define SS_PIN2    14
#define SERVO_PIN  27
#define SERVO_PIN1 32

Servo servo0;
Servo servo1;

// Replace with your Wi-Fi credentials and backend server address before flashing
const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";
const char* serverIP = "YOUR_SERVER_IP";
const int serverPort = 3000;

MFRC522 rfid1(SS_PIN1, RST_PIN1);
MFRC522 rfid2(SS_PIN2, RST_PIN2);

WiFiClient client;

// Mutexes to guard shared hardware buses and network client across FreeRTOS tasks
SemaphoreHandle_t wifiSemaphore;
SemaphoreHandle_t spiMutex;
SemaphoreHandle_t lcdMutex;

LiquidCrystal_I2C lcd(0x27, 20, 4);

void checkRFID(MFRC522 &rfid, const char* moduleName);
String sendUIDToAPI(const String &uid);
void handleGateResponse(const String &response);

void setup() {
  Serial.begin(115200);
  SPI.begin();

  rfid1.PCD_Init();
  rfid2.PCD_Init();

  lcd.begin();
  lcd.backlight();
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("System initializing");

  servo0.attach(SERVO_PIN);
  servo1.attach(SERVO_PIN1);
  servo0.write(90);
  servo1.write(90);

  Serial.println("Connecting to WiFi...");
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(1000);
    Serial.println("Connecting...");
  }
  Serial.println("Connected to WiFi");
  Serial.println(WiFi.localIP());
  lcd.setCursor(0, 1);
  lcd.print("WiFi Connected!");

  wifiSemaphore = xSemaphoreCreateMutex();
  spiMutex = xSemaphoreCreateMutex();
  lcdMutex = xSemaphoreCreateMutex();

  xTaskCreate(rfidTask1, "RFID Task 1", 4096, NULL, 1, NULL);
  xTaskCreate(rfidTask2, "RFID Task 2", 4096, NULL, 1, NULL);

  Serial.println("Ready to scan RFID cards.");
}

void loop() {
  // Tasks handle RFID scanning and gate actuation via FreeRTOS
}

void rfidTask1(void* pvParameters) {
  while (true) {
    checkRFID(rfid1, "Module 1");
    vTaskDelay(pdMS_TO_TICKS(200));
  }
}

void rfidTask2(void* pvParameters) {
  while (true) {
    checkRFID(rfid2, "Module 2");
    vTaskDelay(pdMS_TO_TICKS(200));
  }
}

void checkRFID(MFRC522 &rfid, const char* moduleName) {
  String cardUID = "";

  // Guard shared SPI bus while reading and halting the RFID card
  if (xSemaphoreTake(spiMutex, pdMS_TO_TICKS(500)) == pdTRUE) {
    if (rfid.PICC_IsNewCardPresent() && rfid.PICC_ReadCardSerial()) {
      for (byte i = 0; i < rfid.uid.size; i++) {
        cardUID += String(rfid.uid.uidByte[i], HEX);
      }
      cardUID.toUpperCase();

      rfid.PICC_HaltA();
      rfid.PCD_StopCrypto1();
    }
    xSemaphoreGive(spiMutex);
  }

  if (cardUID.length() == 0) {
    return;
  }

  Serial.print(moduleName);
  Serial.print(" - Card UID: ");
  Serial.println(cardUID);

  // Hold wifiSemaphore strictly during the HTTP request/response exchange
  String response = "";
  if (xSemaphoreTake(wifiSemaphore, portMAX_DELAY) == pdTRUE) {
    response = sendUIDToAPI(cardUID);
    xSemaphoreGive(wifiSemaphore);
  }

  // Operate LCD and gate servo outside wifiSemaphore so the other gate stays responsive
  if (response.length() > 0) {
    handleGateResponse(response);
  }
}

String sendUIDToAPI(const String &uid) {
  if (!client.connect(serverIP, serverPort)) {
    Serial.println("Connection to server failed.");
    return "";
  }

  Serial.println("Sending data to API...");
  String postData = "card_id=" + uid;

  client.println("POST /card/parkinout HTTP/1.1");
  client.print("Host: ");
  client.println(serverIP);
  client.println("Content-Type: application/x-www-form-urlencoded");
  client.print("Content-Length: ");
  client.println(postData.length());
  client.println("Connection: close");
  client.println();
  client.println(postData);

  unsigned long timeout = millis();
  while (client.available() == 0) {
    if (millis() - timeout > 5000) {
      Serial.println(">>> Client Timeout!");
      client.stop();
      return "";
    }
    vTaskDelay(pdMS_TO_TICKS(10));
  }

  String response = "";
  while (client.available()) {
    response += client.readStringUntil('\n');
  }
  client.stop();

  Serial.println("Response from server: " + response);
  return response;
}

void handleGateResponse(const String &response) {
  if (response.indexOf("parked in") >= 0) {
    if (xSemaphoreTake(lcdMutex, pdMS_TO_TICKS(500)) == pdTRUE) {
      lcd.clear();
      lcd.setCursor(0, 0);
      lcd.print("Welcome!");
      xSemaphoreGive(lcdMutex);
    }
    servo0.write(0);
    vTaskDelay(pdMS_TO_TICKS(5000));
    servo0.write(90);
  } else if (response.indexOf("parked out") >= 0) {
    int costIndex = response.indexOf("\"cost\":");
    if (costIndex >= 0) {
      String costString = response.substring(costIndex + 7);
      int endIndex = costString.indexOf(",");
      if (endIndex == -1) {
        endIndex = costString.indexOf("}");
      }
      String cost = costString.substring(0, endIndex);
      cost.trim();

      if (xSemaphoreTake(lcdMutex, pdMS_TO_TICKS(500)) == pdTRUE) {
        lcd.clear();
        lcd.setCursor(0, 0);
        lcd.print("Thank you!");
        lcd.setCursor(0, 1);
        lcd.print("Cost: ");
        lcd.print(cost);
        xSemaphoreGive(lcdMutex);
      }
      servo1.write(0);
      vTaskDelay(pdMS_TO_TICKS(5000));
      servo1.write(90);
    }
  }
}
