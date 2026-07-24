import type { AuraMqttReading } from "../types";

const disclaimer = "Esto no es un diagnostico medico. Es una senal de alerta para priorizar evaluacion clinica.";

export type ConditionSuggestion = {
  title: string;
  detail: string;
  disclaimer: string;
};

export function evaluateConditionRules(reading: Pick<AuraMqttReading, "spo2" | "hr" | "temp" | "gsr_v">): ConditionSuggestion[] {
  const suggestions: ConditionSuggestion[] = [];
  const highHr = reading.hr > 90;
  const veryHighHr = reading.hr > 110;
  const highStress = reading.gsr_v > 2.2;
  const elevatedStress = reading.gsr_v > 1.0;
  const highTemp = reading.temp > 37.5;
  const lowSpo2 = reading.spo2 < 95;

  if (highHr && highStress) {
    suggestions.push({
      title: "Afectacion cardiaca a descartar",
      detail: "Posible afectacion cardiaca - considerar descartar Chagas si el paciente es de zona endemica.",
      disclaimer,
    });
  }

  if (highTemp && elevatedStress) {
    suggestions.push({
      title: "Cuadro febril a vigilar",
      detail: "Considerar dengue/chikungunya si el paciente viene del Chaco tarijeno.",
      disclaimer,
    });
  }

  if (lowSpo2 && veryHighHr) {
    suggestions.push({
      title: "Dificultad respiratoria / hipoxia",
      detail: "Posible dificultad respiratoria o hipoxia; priorizar evaluacion clinica.",
      disclaimer,
    });
  }

  if (suggestions.length === 0) {
    suggestions.push({
      title: "Sin senales de alerta por ahora",
      detail: "Los signos recibidos estan dentro de rangos esperados para esta regla simple.",
      disclaimer,
    });
  }

  return suggestions;
}
