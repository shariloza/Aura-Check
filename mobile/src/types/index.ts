export type RootStackParamList = {
  Queue: undefined;
};

export type AuraReading = {
  device: string;
  spo2: number;
  hr: number;
  temp: number;
  gsr_v: number;
  humidity_pct?: number;
  raw_topic?: string;
  riesgo_pct: number;
  tendencia_subiendo: boolean;
  ts: number;
};

export type MqttConnectionState =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "offline"
  | "error";