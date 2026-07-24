import { Router } from "express";
import { z } from "zod";

import { evaluateConditionRules } from "../services/conditionRules";
import { getLatestMqttReading } from "../mqtt/subscriber";
import { calculateRiskScore } from "../services/riskScore";

const router = Router();

const previewSchema = z.object({
  spo2: z.number().int(),
  hr: z.number().int(),
  temp: z.number(),
  gsr_v: z.number(),
});

router.get("/live", (_req, res) => {
  const latest = getLatestMqttReading();
  if (!latest) {
    res.status(204).send();
    return;
  }

  res.json(latest);
});

router.post("/preview", (req, res, next) => {
  try {
    const reading = previewSchema.parse(req.body);

    res.json({
      risk: calculateRiskScore(reading),
      possibleConditions: evaluateConditionRules(reading),
    });
  } catch (error) {
    next(error);
  }
});

export const readingsRouter = router;
