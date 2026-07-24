import mqtt from "mqtt";
import { z } from "zod";

import { prisma } from "../lib/prisma";
import { getActiveMonitoringPatientId } from "../services/activeMonitoring";
import { calculateRiskScore, isRiskTrendingUp } from "../services/riskScore";
import { mirrorReadingToSheets } from "../services/sheetsSync";

const auraReadingSchema = z.object({
  device: z.string().default("AURA-01"),
  spo2: z.number().int().default(98),
  hr: z.number().int(),
  temp: z.number(),
  gsr_v: z.number(),
  humidity_pct: z.number().optional(),
  riesgo_pct: z.number().optional(),
  tendencia_subiendo: z.boolean().optional(),
  ts: z.number().optional(),
});

const hardwareReadingSchema = z.object({
  GSR_V: z.number(),
  BPM: z.number(),
  Temp: z.number(),
  Hum: z.number().optional(),
});

type NormalizedReading = z.infer<typeof auraReadingSchema>;

let latestMqttReading: (NormalizedReading & { receivedAt: string; topic: string }) | null = null;

export function getLatestMqttReading() {
  return latestMqttReading;
}

const brokerUrl = process.env.MQTT_BROKER_URL ?? "mqtt://broker.hivemq.com:1883";
const topics = (process.env.MQTT_TOPIC ?? "aura-check/tarija/triaje,poligrafo/sensores")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

export function startMqttSubscriber() {
  const client = mqtt.connect(brokerUrl, {
    clientId: `aura-check-backend-${Math.random().toString(16).slice(2)}`,
    clean: true,
    connectTimeout: 8000,
    keepalive: 30,
    reconnectPeriod: 3000,
  });

  client.on("connect", () => {
    console.log(`[mqtt] conectado a ${brokerUrl}`);
    client.subscribe(topics, { qos: 0 }, (error) => {
      if (error) {
        console.error("[mqtt] error al suscribirse:", error.message);
      } else {
        console.log(`[mqtt] escuchando ${topics.join(", ")}`);
      }
    });
  });

  client.on("error", (error) => {
    console.error("[mqtt] error:", error.message);
  });

  client.on("message", async (topic, buffer) => {
    try {
      const payload = JSON.parse(buffer.toString().replace(/:\s*nan/gi, ":null"));
      const reading = normalizeReading(payload);
      latestMqttReading = { ...reading, receivedAt: new Date().toISOString(), topic };
      const patient = await resolveActivePatient();

      console.log(`[mqtt] ${topic}: HR=${reading.hr} TEMP=${reading.temp} GSR=${reading.gsr_v}`);

      if (!patient) {
        console.warn("[mqtt] lectura recibida sin paciente activo; no se persistio.");
        return;
      }

      const previousReadings = await prisma.reading.findMany({
        where: { patientId: patient.id },
        orderBy: { createdAt: "desc" },
        take: 9,
        select: { riesgoPct: true },
      });

      const fallbackRisk = calculateRiskScore(reading);
      const riesgoPct = reading.riesgo_pct ?? fallbackRisk.riesgoPct;
      const tendenciaSubiendo =
        reading.tendencia_subiendo ??
        isRiskTrendingUp([...previousReadings.reverse().map((item) => item.riesgoPct), riesgoPct]);

      const saved = await prisma.reading.create({
        data: {
          patientId: patient.id,
          spo2: reading.spo2,
          hr: reading.hr,
          temp: reading.temp,
          gsrVoltage: reading.gsr_v,
          riesgoPct,
          tendenciaSubiendo,
        },
      });

      await mirrorReadingToSheets(patient, saved).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "error desconocido";
        console.error("[sheets] no se pudo espejar lectura:", message);
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "payload invalido";
      console.error("[mqtt] lectura descartada:", message);
    }
  });

  return client;
}

function normalizeReading(payload: unknown): NormalizedReading {
  const hardware = hardwareReadingSchema.safeParse(payload);
  if (hardware.success) {
    return auraReadingSchema.parse({
      device: "ESP32-DAQ",
      spo2: 98,
      hr: Math.round(hardware.data.BPM),
      temp: hardware.data.Temp,
      gsr_v: hardware.data.GSR_V,
      humidity_pct: hardware.data.Hum,
      ts: Date.now(),
    });
  }

  return auraReadingSchema.parse(payload);
}

async function resolveActivePatient() {
  if (process.env.AURA_ACTIVE_PATIENT_ID) {
    return prisma.patient.findFirst({ where: { id: process.env.AURA_ACTIVE_PATIENT_ID, activo: true } });
  }

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  return prisma.patient.findFirst({
    where: {
      createdAt: {
        gte: startOfDay,
      },
    },
    orderBy: { createdAt: "desc" },
  });
}