import { Router } from "express";
import { z } from "zod";

import { prisma } from "../lib/prisma";
import { setActiveMonitoringPatientId } from "../services/activeMonitoring";

const router = Router();
const RECENT_WINDOW_MS = 30_000;

const createPatientSchema = z.object({
  nombre: z.string().min(1),
  edad: z.number().int().min(0).max(120),
  pesoKg: z.number().min(0.5).max(350),
  comunidad: z.string().min(1).optional(),
});

const updatePatientSchema = z.object({
  nombre: z.string().min(1).optional(),
  edad: z.number().int().min(0).max(120).optional(),
  pesoKg: z.number().min(0.5).max(350).nullable().optional(),
  comunidad: z.string().min(1).optional(),
  activo: z.boolean().optional(),
});

const noteSchema = z.object({
  notas: z.string().min(1),
});

router.get("/monitored-count", async (_req, res, next) => {
  try {
    const since = new Date(Date.now() - RECENT_WINDOW_MS);
    const patients = await prisma.patient.findMany({
      where: {
        activo: true,
        readings: { some: { createdAt: { gte: since } } },
      },
      select: { id: true },
    });

    res.json({ count: patients.length, recentWindowSeconds: RECENT_WINDOW_MS / 1000 });
  } catch (error) {
    next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const active = typeof req.query.active === "string" ? req.query.active : undefined;

    const patients = await prisma.patient.findMany({
      where: {
        ...(q
          ? {
              OR: [
                { nombre: { contains: q, mode: "insensitive" } },
                { comunidad: { contains: q, mode: "insensitive" } },
                { ficha: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
        ...(active === "true" ? { activo: true } : active === "false" ? { activo: false } : {}),
      },
      orderBy: [{ activo: "desc" }, { createdAt: "desc" }],
      take: 50,
      include: {
        readings: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    res.json(patients);
  } catch (error) {
    next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const input = createPatientSchema.parse(req.body);
    const patient = await prisma.patient.create({
      data: {
        nombre: input.nombre,
        edad: input.edad,
        pesoKg: input.pesoKg,
        comunidad: input.comunidad ?? "Tarija",
        ficha: createFicha(),
        activo: true,
      },
    });

    res.status(201).json(patient);
  } catch (error) {
    next(error);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    const input = updatePatientSchema.parse(req.body);
    const patient = await prisma.patient.update({
      where: { id: req.params.id },
      data: input,
      include: {
        readings: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    res.json(patient);
  } catch (error) {
    next(error);
  }
});


router.post("/:id/start-test", async (req, res, next) => {
  try {
    const patient = await prisma.patient.update({
      where: { id: req.params.id },
      data: { activo: true },
      include: {
        readings: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    setActiveMonitoringPatientId(patient.id);
    res.json({ patient, message: "Paciente listo para nueva prueba." });
  } catch (error) {
    next(error);
  }
});
router.get("/:id/readings", async (req, res, next) => {
  try {
    const limit = Number(req.query.limit ?? 100);
    const readings = await prisma.reading.findMany({
      where: { patientId: req.params.id },
      orderBy: { createdAt: "desc" },
      take: Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 300) : 100,
    });

    res.json(readings);
  } catch (error) {
    next(error);
  }
});

router.post("/:id/notes", async (req, res, next) => {
  try {
    const input = noteSchema.parse(req.body);
    const latest = await prisma.reading.findFirst({
      where: { patientId: req.params.id },
      orderBy: { createdAt: "desc" },
    });

    if (!latest) {
      res.status(404).json({ error: "El paciente aun no tiene lecturas para asociar la nota." });
      return;
    }

    const reading = await prisma.reading.update({
      where: { id: latest.id },
      data: { notas: input.notas },
    });

    res.json(reading);
  } catch (error) {
    next(error);
  }
});

function createFicha() {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `AURA-${stamp}-${suffix}`;
}

export const patientsRouter = router;