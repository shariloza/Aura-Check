export type AuraMqttReading = {
  device: string;
  spo2: number;
  hr: number;
  temp: number;
  gsr_v: number;
  riesgo_pct?: number;
  tendencia_subiendo?: boolean;
  ts?: number;
};

export type RiskBreakdown = {
  spo2: number;
  hr: number;
  temp: number;
  gsr: number;
  total: number;
  riesgoPct: number;
};
