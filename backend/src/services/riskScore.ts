import type { AuraMqttReading, RiskBreakdown } from "../types";

export function calculateRiskScore(reading: Pick<AuraMqttReading, "spo2" | "hr" | "temp" | "gsr_v">): RiskBreakdown {
  const spo2Points = reading.spo2 < 92 ? 3 : reading.spo2 < 95 ? 2 : reading.spo2 < 97 ? 1 : 0;
  const hrPoints = reading.hr < 50 || reading.hr > 130 ? 3 : reading.hr > 110 ? 2 : reading.hr > 90 || reading.hr < 60 ? 1 : 0;
  const tempPoints = reading.temp < 35 || reading.temp > 39 ? 3 : reading.temp > 38 ? 2 : reading.temp > 37.5 ? 1 : 0;
  const gsrPoints = reading.gsr_v > 2.2 ? 3 : reading.gsr_v > 1.0 ? 1 : 0;
  const total = spo2Points + hrPoints + tempPoints + gsrPoints;

  return {
    spo2: spo2Points,
    hr: hrPoints,
    temp: tempPoints,
    gsr: gsrPoints,
    total,
    riesgoPct: (total / 12) * 100,
  };
}

export function isRiskTrendingUp(riskValues: number[]) {
  const values = riskValues.slice(-10);
  if (values.length < 3) {
    return false;
  }

  const n = values.length;
  const sumX = values.reduce((sum, _value, index) => sum + index, 0);
  const sumY = values.reduce((sum, value) => sum + value, 0);
  const sumXY = values.reduce((sum, value, index) => sum + index * value, 0);
  const sumXX = values.reduce((sum, _value, index) => sum + index * index, 0);
  const denominator = n * sumXX - sumX * sumX;

  if (denominator === 0) {
    return false;
  }

  const slope = (n * sumXY - sumX * sumY) / denominator;
  return slope > 1.5;
}
