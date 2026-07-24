import "dotenv/config";

import cors from "cors";
import express, { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

import { startMqttSubscriber } from "./mqtt/subscriber";
import { patientsRouter } from "./routes/patients";
import { readingsRouter } from "./routes/readings";

const app = express();
const port = Number(process.env.PORT ?? 4000);

app.use(cors({ origin: process.env.CORS_ORIGIN ?? "*" }));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "aura-check-backend" });
});

app.use("/patients", patientsRouter);
app.use("/readings", readingsRouter);

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: "Datos invalidos", details: error.flatten() });
    return;
  }

  console.error("[api] error:", error);
  res.status(500).json({ error: "Error interno del servidor" });
};

app.use(errorHandler);

app.listen(port, () => {
  console.log(`[api] Aura-Check backend escuchando en http://localhost:${port}`);
  startMqttSubscriber();
});
