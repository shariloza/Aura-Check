import mqtt, { MqttClient } from "mqtt";

import type { AuraReading, MqttConnectionState } from "../types";

const BROKER_URL = "wss://broker.hivemq.com:8884/mqtt";
const TOPICS = ["aura-check/tarija/triaje", "poligrafo/sensores"] as const;

export type MqttHandlers = {
  onConnectionChange: (state: MqttConnectionState) => void;
  onMessage: (payload: string, reading?: AuraReading) => void;
  onError: (message: string) => void;
};

let client: MqttClient | null = null;

export function connectAuraMqtt(handlers: MqttHandlers) {
  if (client) {
    return () => disconnectAuraMqtt();
  }

  handlers.onConnectionChange("connecting");

  client = mqtt.connect(BROKER_URL, {
    clientId: `aura-check-mobile-${Math.random().toString(16).slice(2)}`,
    clean: true,
    connectTimeout: 8000,
    keepalive: 30,
    reconnectPeriod: 3000,
  });

  client.on("connect", () => {
    handlers.onConnectionChange("connected");
    client?.subscribe([...TOPICS], { qos: 0 }, (error) => {
      if (error) {
        handlers.onConnectionChange("error");
        handlers.onError(error.message);
      }
    });
  });

  client.on("reconnect", () => handlers.onConnectionChange("reconnecting"));
  client.on("offline", () => handlers.onConnectionChange("offline"));
  client.on("error", (error) => {
    handlers.onConnectionChange("error");
    handlers.onError(error.message);
  });

  client.on("message", (topic, buffer) => {
    const payload = buffer.toString();
    handlers.onMessage(payload, parseAuraReading(payload, topic));
  });

  return () => disconnectAuraMqtt();
}

export function disconnectAuraMqtt() {
  client?.end(true);
  client = null;
}

function parseAuraReading(payload: string, topic: string): AuraReading | undefined {
  try {
    const parsed = JSON.parse(payload) as Record<string, unknown>;

    if (isNumber(parsed.GSR_V) && isNumber(parsed.BPM) && isNumber(parsed.Temp)) {
      const hr = Math.round(parsed.BPM);
      const temp = Number(parsed.Temp);
      const gsr = Number(parsed.GSR_V);
      const risk = calculateRisk({ spo2: 98, hr, temp, gsr_v: gsr });

      return {
        device: typeof parsed.device === "string" ? parsed.device : "ESP32-DAQ",
        spo2: 98,
        hr,
        temp,
        gsr_v: gsr,
        humidity_pct: isNumber(parsed.Hum) ? Number(parsed.Hum) : undefined,
        raw_topic: topic,
        riesgo_pct: risk,
        tendencia_subiendo: false,
        ts: Date.now(),
      };
    }

    if (isNumber(parsed.spo2) && isNumber(parsed.hr) && isNumber(parsed.temp) && isNumber(parsed.gsr_v)) {
      return {
        device: typeof parsed.device === "string" ? parsed.device : "AURA-01",
        spo2: Math.round(parsed.spo2),
        hr: Math.round(parsed.hr),
        temp: Number(parsed.temp),
        gsr_v: Number(parsed.gsr_v),
        humidity_pct: isNumber(parsed.humidity_pct) ? Number(parsed.humidity_pct) : undefined,
        raw_topic: topic,
        riesgo_pct: isNumber(parsed.riesgo_pct) ? Number(parsed.riesgo_pct) : calculateRisk({
          spo2: Number(parsed.spo2),
          hr: Number(parsed.hr),
          temp: Number(parsed.temp),
          gsr_v: Number(parsed.gsr_v),
        }),
        tendencia_subiendo: typeof parsed.tendencia_subiendo === "boolean" ? parsed.tendencia_subiendo : false,
        ts: isNumber(parsed.ts) ? Number(parsed.ts) : Date.now(),
      };
    }
  } catch {
    return undefined;
  }

  return undefined;
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function calculateRisk(reading: Pick<AuraReading, "spo2" | "hr" | "temp" | "gsr_v">) {
  const spo2Points = reading.spo2 < 92 ? 3 : reading.spo2 < 95 ? 2 : reading.spo2 < 97 ? 1 : 0;
  const hrPoints = reading.hr < 50 || reading.hr > 130 ? 3 : reading.hr > 110 ? 2 : reading.hr > 90 || reading.hr < 60 ? 1 : 0;
  const tempPoints = reading.temp < 35 || reading.temp > 39 ? 3 : reading.temp > 38 ? 2 : reading.temp > 37.5 ? 1 : 0;
  const gsrPoints = reading.gsr_v > 2.2 ? 3 : reading.gsr_v > 1.0 ? 1 : 0;
  return Math.round(((spo2Points + hrPoints + tempPoints + gsrPoints) / 12) * 100);
}

export const mqttConfig = {
  brokerUrl: BROKER_URL,
  topics: TOPICS,
} as const;