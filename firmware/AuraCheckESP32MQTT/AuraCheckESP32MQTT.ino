// =========================================================================
// Aura-Check ESP32 MQTT
// Sensores: GSR, MAX30102 BPM, BME280 temperatura/humedad
// Publica cada 1 segundo en JSON para la app y backend Aura-Check.
// =========================================================================

#include <WiFi.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <Adafruit_Sensor.h>
#include <Adafruit_BME280.h>
#include "MAX30105.h"
#include "heartRate.h"

// Cambia estos valores en Arduino IDE antes de cargar al ESP32.
const char* ssid = "TU_WIFI";
const char* password = "TU_PASSWORD";

// Broker publico usado tambien por la app y el backend.
const char* mqtt_server = "broker.hivemq.com";
const int mqtt_port = 1883;
const char* mqtt_topic = "poligrafo/sensores";

WiFiClient espClient;
PubSubClient client(espClient);

const int pinSensorGSR = 34;

Adafruit_BME280 bme;
MAX30105 particleSensor;

const float b0 = 0.02008337, b1 = 0.04016673, b2 = 0.02008337;
const float a1 = -1.56101808, a2 = 0.64135154;
float x_1 = 0.0, x_2 = 0.0, y_1 = 0.0, y_2 = 0.0;
bool primeraLecturaGSR = true;
float voltajeGSR = 0.0;

const byte RATE_SIZE = 4;
byte rates[RATE_SIZE];
byte rateSpot = 0;
long lastBeat = 0;
float beatsPerMinute;
int beatAvg = 0;

unsigned long tiempoGSR = 0;
unsigned long tiempoLento = 0;

void setup_wifi() {
  delay(10);
  Serial.print("Conectando a WiFi: ");
  Serial.println(ssid);
  WiFi.begin(ssid, password);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println(" WiFi conectado.");
  Serial.print("IP ESP32: ");
  Serial.println(WiFi.localIP());
}

void reconnect() {
  while (!client.connected()) {
    String clientId = "AuraCheckESP32-" + String((uint32_t)ESP.getEfuseMac(), HEX);
    Serial.print("Conectando MQTT como ");
    Serial.print(clientId);
    Serial.print("...");

    if (client.connect(clientId.c_str())) {
      Serial.println(" conectado.");
    } else {
      Serial.print(" fallo rc=");
      Serial.print(client.state());
      Serial.println("; reintento en 5s");
      delay(5000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);

  setup_wifi();
  client.setServer(mqtt_server, mqtt_port);

  if (!bme.begin(0x76)) {
    Serial.println("BME280 no encontrado en 0x76. Probando 0x77...");
    if (!bme.begin(0x77)) {
      Serial.println("ALERTA: BME280 no detectado.");
    } else {
      Serial.println("BME280 detectado en 0x77.");
    }
  } else {
    Serial.println("BME280 detectado en 0x76.");
  }

  if (!particleSensor.begin(Wire, I2C_SPEED_FAST)) {
    Serial.println("ALERTA: MAX30102 no detectado.");
  } else {
    particleSensor.setup();
    particleSensor.setPulseAmplitudeRed(0x0A);
    particleSensor.setPulseAmplitudeIR(0x0A);
    Serial.println("MAX30102 detectado.");
  }
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    setup_wifi();
  }

  if (!client.connected()) {
    reconnect();
  }
  client.loop();

  unsigned long currentMillis = millis();

  long irValue = particleSensor.getIR();
  if (checkForBeat(irValue)) {
    long delta = millis() - lastBeat;
    lastBeat = millis();
    beatsPerMinute = 60 / (delta / 1000.0);

    if (beatsPerMinute < 255 && beatsPerMinute > 20) {
      rates[rateSpot++] = (byte)beatsPerMinute;
      rateSpot %= RATE_SIZE;
      beatAvg = 0;
      for (byte x = 0; x < RATE_SIZE; x++) beatAvg += rates[x];
      beatAvg /= RATE_SIZE;
    }
  }
  if (irValue < 50000) beatAvg = 0;

  if (currentMillis - tiempoGSR >= 50) {
    tiempoGSR = currentMillis;

    int adcCrudo = analogRead(pinSensorGSR);
    float adcFiltrado = 0.0;

    if (primeraLecturaGSR) {
      x_1 = x_2 = y_1 = y_2 = adcFiltrado = adcCrudo;
      primeraLecturaGSR = false;
    } else {
      adcFiltrado = (b0 * adcCrudo) + (b1 * x_1) + (b2 * x_2) - (a1 * y_1) - (a2 * y_2);
      x_2 = x_1;
      x_1 = adcCrudo;
      y_2 = y_1;
      y_1 = adcFiltrado;
    }

    voltajeGSR = (adcFiltrado / 4095.0) * 3.3;
  }

  if (currentMillis - tiempoLento >= 1000) {
    tiempoLento = currentMillis;

    float tempAmb = bme.readTemperature();
    float humAmb = bme.readHumidity();

    String payload = "{";
    payload += "\"GSR_V\":" + String(voltajeGSR, 3) + ",";
    payload += "\"BPM\":" + String(beatAvg) + ",";
    payload += "\"Temp\":" + String(tempAmb, 2) + ",";
    payload += "\"Hum\":" + String(humAmb, 2);
    payload += "}";

    bool ok = client.publish(mqtt_topic, payload.c_str());

    Serial.print(ok ? "MQTT OK " : "MQTT ERROR ");
    Serial.print(mqtt_topic);
    Serial.print(" -> ");
    Serial.println(payload);
  }
}