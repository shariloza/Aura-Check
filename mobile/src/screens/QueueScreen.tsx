import { useEffect, useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";

import { connectAuraMqtt } from "../services/mqttClient";
import type { AuraReading, MqttConnectionState } from "../types";

type Tab = "eval" | "registro" | "historial";
type SymptomKey =
  | "fiebre"
  | "cefalea"
  | "dolor_retroocular"
  | "mialgia"
  | "dolor_articular"
  | "nauseas"
  | "vomitos"
  | "erupcion_cutanea"
  | "fatiga"
  | "dolor_pecho"
  | "disnea"
  | "dolor_abdominal"
  | "sangrado_mucosas"
  | "diarrea"
  | "picadura_mosquito_reciente"
  | "contacto_vinchuca";

type ApiPatient = {
  id: string;
  nombre: string;
  edad: number;
  pesoKg?: number | null;
  comunidad: string;
  ficha: string;
  createdAt: string;
  readings?: ApiReading[];
  activo?: boolean;
};

type ApiReading = {
  id?: string;
  spo2: number;
  hr: number;
  temp: number;
  gsrVoltage: number;
  riesgoPct: number;
  tendenciaSubiendo: boolean;
  notas?: string | null;
  createdAt: string;
};


type LiveMqttReading = {
  device: string;
  spo2: number;
  hr: number;
  temp: number;
  gsr_v: number;
  humidity_pct?: number;
  riesgo_pct?: number;
  tendencia_subiendo?: boolean;
  ts?: number;
  receivedAt?: string;
  topic?: string;
};
type Probability = {
  label: string;
  value: number;
  color: string;
};

const LAN_API_URL = "http://172.22.31.247:4000";
const API_URL = Platform.OS === "web" ? "http://localhost:4000" : LAN_API_URL;
const demoPatients: ApiPatient[] = [
  { id: "demo-rosa", nombre: "Rosa Mamani", edad: 62, pesoKg: 58, comunidad: "Chocloca", ficha: "#0142", createdAt: new Date().toISOString() },
  { id: "demo-julio", nombre: "Julio Choque", edad: 8, pesoKg: 25, comunidad: "El Puente", ficha: "#0143", createdAt: new Date().toISOString() },
  { id: "demo-elena", nombre: "Elena Flores", edad: 34, pesoKg: 64, comunidad: "Entre Rios", ficha: "#0144", createdAt: new Date().toISOString() },
  { id: "demo-teodoro", nombre: "Teodoro Vargas", edad: 71, pesoKg: 70, comunidad: "Yacuiba", ficha: "#0145", createdAt: new Date().toISOString() },
];

const demoReading: AuraReading = {
  device: "AURA-01",
  spo2: 96,
  hr: 88,
  temp: 37.4,
  gsr_v: 2.4,
  riesgo_pct: 62,
  tendencia_subiendo: true,
  ts: Date.now(),
};

const symptomOptions: Array<{ key: SymptomKey; label: string }> = [
  { key: "fiebre", label: "Fiebre" },
  { key: "cefalea", label: "Cefalea" },
  { key: "dolor_retroocular", label: "Dolor ocular" },
  { key: "mialgia", label: "Mialgia" },
  { key: "dolor_articular", label: "Dolor articular" },
  { key: "nauseas", label: "Nauseas" },
  { key: "vomitos", label: "Vomitos" },
  { key: "erupcion_cutanea", label: "Erupcion" },
  { key: "fatiga", label: "Fatiga" },
  { key: "dolor_pecho", label: "Dolor pecho" },
  { key: "disnea", label: "Disnea" },
  { key: "dolor_abdominal", label: "Dolor abdominal" },
  { key: "sangrado_mucosas", label: "Sangrado" },
  { key: "diarrea", label: "Diarrea" },
  { key: "picadura_mosquito_reciente", label: "Picadura reciente" },
  { key: "contacto_vinchuca", label: "Contacto vinchuca" },
];

export function QueueScreen() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;
  const [patients, setPatients] = useState<ApiPatient[]>(demoPatients);
  const [selectedId, setSelectedId] = useState(demoPatients[0].id);
  const [tab, setTab] = useState<Tab>("eval");
  const [selectedSymptoms, setSelectedSymptoms] = useState<Record<SymptomKey, boolean>>({
    fiebre: true,
    cefalea: true,
    dolor_retroocular: false,
    mialgia: true,
    dolor_articular: false,
    nauseas: false,
    vomitos: false,
    erupcion_cutanea: false,
    fatiga: true,
    dolor_pecho: false,
    disnea: false,
    dolor_abdominal: false,
    sangrado_mucosas: false,
    diarrea: false,
    picadura_mosquito_reciente: true,
    contacto_vinchuca: false,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [historyPatientId, setHistoryPatientId] = useState(demoPatients[0].id);
  const [historyReadings, setHistoryReadings] = useState<ApiReading[]>([]);
  const [monitoredCount, setMonitoredCount] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formAge, setFormAge] = useState("");
  const [formWeight, setFormWeight] = useState("");
  const [formCommunity, setFormCommunity] = useState("Tarija");
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);
  const [connectionState, setConnectionState] = useState<MqttConnectionState>("offline");
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const [lastReading, setLastReading] = useState<AuraReading | undefined>();
  const [receivedCount, setReceivedCount] = useState(0);

  function setLastMessage(_payload: string, reading?: AuraReading) {
    if (reading) setLastReading(reading);
    setReceivedCount((current) => current + 1);
    setErrorMessage(undefined);
  }

  useEffect(() => {
    const disconnect = connectAuraMqtt({
      onConnectionChange: setConnectionState,
      onError: setErrorMessage,
      onMessage: setLastMessage,
    });

    return disconnect;
  }, [setConnectionState, setErrorMessage, setLastMessage]);

  useEffect(() => {
    let cancelled = false;

    async function loadPatients() {
      try {
        const query = searchQuery.trim() ? `?q=${encodeURIComponent(searchQuery.trim())}` : "";
        const response = await fetch(`${API_URL}/patients${query}`);
        if (!response.ok) return;
        const data = (await response.json()) as ApiPatient[];
        if (!cancelled && data.length > 0) {
          setPatients(data);
          setSelectedId((current) => (data.some((patient) => patient.id === current) ? current : data[0].id));
          setHistoryPatientId((current) => (data.some((patient) => patient.id === current) ? current : data[0].id));
        }
      } catch {
        return;
      }
    }

    loadPatients();
    const timer = setInterval(loadPatients, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [searchQuery]);

  useEffect(() => {
    let cancelled = false;

    async function loadLiveReading() {
      try {
        const response = await fetch(`${API_URL}/readings/live`);
        if (response.status === 204 || !response.ok) return;
        const data = (await response.json()) as LiveMqttReading;
        if (!cancelled) {
          setLastReading(liveReadingToAura(data));
        }
      } catch {
        return;
      }
    }

    loadLiveReading();
    const timer = setInterval(loadLiveReading, 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadMonitoredCount() {
      try {
        const response = await fetch(`${API_URL}/patients/monitored-count`);
        if (!response.ok) return;
        const data = (await response.json()) as { count: number };
        if (!cancelled) setMonitoredCount(data.count);
      } catch {
        return;
      }
    }

    loadMonitoredCount();
    const timer = setInterval(loadMonitoredCount, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (patients.length > 0 && !patients.some((patient) => patient.id === historyPatientId)) {
      setHistoryPatientId(patients[0].id);
    }
  }, [patients, historyPatientId]);

  useEffect(() => {
    let cancelled = false;

    async function loadHistory() {
      if (!historyPatientId) return;
      try {
        const response = await fetch(`${API_URL}/patients/${historyPatientId}/readings?limit=100`);
        if (!response.ok) return;
        const data = (await response.json()) as ApiReading[];
        if (!cancelled) setHistoryReadings(data);
      } catch {
        return;
      }
    }

    loadHistory();
    const timer = setInterval(loadHistory, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [historyPatientId]);
  const selectedPatient = patients.find((patient) => patient.id === selectedId) ?? patients[0];
  const latestApiReading = selectedPatient?.readings?.[0];
  const reading = useMemo(
    () => (lastReading ?? (latestApiReading ? apiReadingToAura(latestApiReading) : demoReading)),
    [lastReading, latestApiReading],
  );
  const probabilities = useMemo(() => calculateProbabilities(reading, selectedSymptoms), [reading, selectedSymptoms]);
  const status = getStatus(reading, probabilities[0].value);
  const priorityMessage = getPriorityMessage(probabilities[0].label);
  const spo2History = useMemo(() => buildSpo2History(reading.spo2), [reading.spo2]);

  function toggleSymptom(key: SymptomKey) {
    setSelectedSymptoms((current) => ({ ...current, [key]: !current[key] }));
  }

  async function savePatient() {
    const nombre = formName.trim();
    const edad = Number(formAge);
    const pesoKg = Number(formWeight.replace(",", "."));
    const comunidad = formCommunity.trim() || "Tarija";

    if (!nombre || !Number.isFinite(edad) || !Number.isFinite(pesoKg)) {
      setRegisterError("Completa nombre, edad y peso con valores validos.");
      return;
    }

    if (edad < 0 || edad > 120 || pesoKg <= 0 || pesoKg > 350) {
      setRegisterError("Revisa edad o peso: los valores estan fuera de rango.");
      return;
    }

    setIsRegistering(true);
    setRegisterError(null);

    try {
      const response = await fetch(editingId ? `${API_URL}/patients/${editingId}` : `${API_URL}/patients`, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre, edad: Math.round(edad), pesoKg, comunidad }),
      });

      if (!response.ok) {
        setRegisterError("No se pudo registrar. Verifica que el backend este encendido.");
        return;
      }

      const patient = (await response.json()) as ApiPatient;
      setPatients((current) => editingId ? current.map((item) => item.id === patient.id ? patient : item) : [patient, ...current]);
      setSelectedId(patient.id);
      setFormName("");
      setFormAge("");
      setFormWeight("");
      setFormCommunity("Tarija");
      setEditingId(null);
      setTab("eval");
    } catch {
      setRegisterError("No se pudo conectar con el backend.");
    } finally {
      setIsRegistering(false);
    }
  }


  function selectPatient(patient: ApiPatient) {
    setSelectedId(patient.id);
    setHistoryPatientId(patient.id);
  }

  function startEditPatient(patient: ApiPatient) {
    setEditingId(patient.id);
    setFormName(patient.nombre);
    setFormAge(String(patient.edad));
    setFormWeight(typeof patient.pesoKg === "number" ? String(patient.pesoKg) : "");
    setFormCommunity(patient.comunidad);
    setTab("registro");
  }

  function clearPatientForm() {
    setEditingId(null);
    setFormName("");
    setFormAge("");
    setFormWeight("");
    setFormCommunity("Tarija");
    setRegisterError(null);
  }


  async function startQuickTest(patient: ApiPatient) {
    try {
      const response = await fetch(`${API_URL}/patients/${patient.id}/start-test`, { method: "POST" });
      if (!response.ok) return;
      const data = (await response.json()) as { patient: ApiPatient };
      setPatients((current) => current.map((item) => item.id === data.patient.id ? data.patient : item));
      selectPatient(data.patient);
      setLastReading(undefined);
      setTab("eval");
    } catch {
      return;
    }
  }
  async function togglePatientActive(patient: ApiPatient) {
    try {
      const response = await fetch(`${API_URL}/patients/${patient.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activo: !patient.activo }),
      });
      if (!response.ok) return;
      const updated = (await response.json()) as ApiPatient;
      setPatients((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch {
      return;
    }
  }
  return (
    <View style={styles.appFrame}>
      <ScrollView style={[styles.phone, isDesktop && styles.desktopPage]} contentContainerStyle={[styles.scrollContent, isDesktop && styles.desktopScrollContent]}>
        <View style={[styles.header, isDesktop && styles.desktopHeader]}>
          <View style={styles.headerTop}>
            <View>
              <Text style={styles.eyebrow}>Aura-Check</Text>
              <Text style={styles.headerTitle}>Evaluacion del paciente</Text>
            </View>
            <Pressable style={styles.iconButton} onPress={() => setTab("registro")} accessibilityRole="button">
              <Text style={styles.iconButtonText}>+</Text>
            </Pressable>
          </View>

          <View style={styles.patientCard}>
            <View style={styles.patientAvatar}><Text style={styles.patientAvatarText}>{initials(selectedPatient.nombre)}</Text></View>
            <View style={styles.patientInfo}>
              <Text style={styles.patientName} numberOfLines={1}>{selectedPatient.nombre}</Text>
              <Text style={styles.patientMeta} numberOfLines={1}>{selectedPatient.edad} anos - {selectedPatient.comunidad} - {selectedPatient.ficha}</Text>
            </View>
            <Pressable style={styles.editButton} onPress={() => startEditPatient(selectedPatient)}>
              <Text style={styles.editButtonText}>Editar</Text>
            </Pressable>
          </View>
        </View>

        <View style={[styles.contentPanel, isDesktop && styles.desktopContentPanel]}>
          {tab === "eval" ? (
            <>
              <StatusBanner title={status.title} description={status.description} tone={status.tone} />
              <View style={styles.liveStrip}>
                <Text style={styles.liveText}>MQTT: {connectionState} - lecturas: {receivedCount}</Text>
                {errorMessage ? <Text style={styles.liveError}>{errorMessage}</Text> : null}
              </View>

              <Text style={styles.sectionLabel}>Paciente en evaluacion</Text>
              <View style={styles.formCard}>
                <TextInput value={searchQuery} onChangeText={setSearchQuery} placeholder="Buscar paciente por nombre, ficha o comunidad" placeholderTextColor="#8B96A3" style={styles.input} />
                <Text style={styles.helperText}>Activos con datos recientes: {monitoredCount}</Text>
                {patients.slice(0, 5).map((patient, index) => (
                  <PatientRow key={patient.id} patient={patient} index={index} selected={patient.id === selectedPatient.id} onSelect={() => selectPatient(patient)} onEdit={() => startEditPatient(patient)} onToggle={() => togglePatientActive(patient)} />
                ))}
              </View>

              <VitalCard title="Saturacion de oxigeno" value={`${reading.spo2}`} unit="%" status={reading.spo2 < 92 ? "Alerta" : "Normal"} color="#C0392B" />
              <VitalCard title="Frecuencia cardiaca" value={`${reading.hr}`} unit="lpm" status={reading.hr > 105 ? "Revisar" : "Normal"} color="#2F855A" />
              <VitalCard title="Temperatura" value={reading.temp.toFixed(1)} unit="C" status={reading.temp >= 38 ? "Fiebre" : "Normal"} color="#D98E2B" />
              <VitalCard title="Conductancia / estres" value={reading.gsr_v.toFixed(2)} unit="V" status={reading.gsr_v > 2.5 ? "Alto" : "Estable"} color="#5B4B8A" />
              <VitalCard title="Humedad ambiental" value={reading.humidity_pct?.toFixed(1) ?? "--"} unit="%" status={reading.humidity_pct == null ? "Sin dato" : "Normal"} color="#2C5BB0" />

              <Text style={styles.sectionLabel}>Probabilidad orientativa</Text>
              <View style={styles.probMessage}>
                <Text style={styles.probIcon}>!</Text>
                <View style={styles.flexOne}>
                  <Text style={styles.probTitle}>Compatibilidad por sintomas y signos vitales</Text>
                </View>
              </View>
              <View style={styles.probCard}>
                {probabilities.map((probability) => <ProbabilityRow key={probability.label} probability={probability} />)}
              </View>

              <Text style={styles.sectionLabel}>Mensaje</Text>
              <View style={styles.messageCard}>
                <Text style={styles.messageText}>{priorityMessage}</Text>
              </View>

              <Pressable style={styles.ctaButton} onPress={() => setTab("registro")}>
                <Text style={styles.ctaText}>Actualizar sintomas y registro</Text>
              </Pressable>
            </>
          ) : null}

          {tab === "registro" ? (
            <>
              <Text style={styles.sectionLabel}>Cola de triaje</Text>
              {patients.map((patient, index) => (
                <Pressable key={patient.id} style={[styles.queueItem, patient.id === selectedPatient.id && styles.queueItemSelected]} onPress={() => setSelectedId(patient.id)}>
                  <View style={[styles.queueAvatar, { backgroundColor: avatarColor(index) }]}><Text style={styles.queueAvatarText}>{initials(patient.nombre)}</Text></View>
                  <View style={styles.patientInfo}>
                    <Text style={styles.queueName}>{patient.nombre}</Text>
                    <Text style={styles.queueMeta}>{patient.edad} anos - {formatWeight(patient.pesoKg)} - {timeAgo(patient.createdAt)}</Text>
                  </View>
                  <View style={[styles.queueDot, { backgroundColor: index === 0 ? "#B23A2E" : index === 1 ? "#B67A16" : "#1E8E5A" }]} />
                </Pressable>
              ))}

              <Text style={styles.sectionLabel}>Nuevo paciente</Text>
              <View style={styles.formCard}>
                <TextInput value={formName} onChangeText={setFormName} placeholder="Nombre completo" placeholderTextColor="#8B96A3" style={styles.input} />
                <View style={styles.inputRow}>
                  <TextInput value={formAge} onChangeText={setFormAge} placeholder="Edad" placeholderTextColor="#8B96A3" keyboardType="numeric" style={[styles.input, styles.halfInput]} />
                  <TextInput value={formWeight} onChangeText={setFormWeight} placeholder="Peso kg" placeholderTextColor="#8B96A3" keyboardType="decimal-pad" style={[styles.input, styles.halfInput]} />
                </View>
                <TextInput value={formCommunity} onChangeText={setFormCommunity} placeholder="Comunidad" placeholderTextColor="#8B96A3" style={styles.input} />
                {registerError ? <Text style={styles.formError}>{registerError}</Text> : null}
                <Pressable style={[styles.ctaButton, isRegistering && styles.ctaDisabled]} onPress={savePatient} disabled={isRegistering}>
                  <Text style={styles.ctaText}>{isRegistering ? "Guardando..." : editingId ? "Guardar cambios" : "Guardar paciente"}</Text>
                </Pressable>
                {editingId ? <Pressable style={styles.secondaryButton} onPress={clearPatientForm}><Text style={styles.secondaryButtonText}>Cancelar edicion</Text></Pressable> : null}
              </View>

              <Text style={styles.sectionLabel}>Sintomas</Text>
              <View style={styles.formCard}>
                <Text style={styles.helperText}>Marca lo observado o referido por el paciente.</Text>
                <View style={styles.symptomChips}>
                  {symptomOptions.map((symptom) => (
                    <Pressable key={symptom.key} style={[styles.chip, selectedSymptoms[symptom.key] && styles.chipSelected]} onPress={() => toggleSymptom(symptom.key)}>
                      <Text style={[styles.chipText, selectedSymptoms[symptom.key] && styles.chipTextSelected]}>{symptom.label}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </>
          ) : null}

          {tab === "historial" ? (
            <>
              <Text style={styles.sectionLabel}>Historial SpO2</Text>
              <View style={styles.historyCard}>
                <View style={styles.historyHead}>
                  <Text style={styles.historyTitle}>Ultimas lecturas</Text>
                  <Text style={styles.historyStat}>Lecturas recientes</Text>
                </View>
                <View style={styles.historyChips}>
                  {spo2History.map((value, index) => (
                    <View key={`${value}-${index}`} style={[styles.historyChip, index === 0 && styles.historyChipLatest]}>
                      <Text style={[styles.historyValue, index === 0 && styles.historyLatestText]}>{value}%</Text>
                      <Text style={[styles.historyTime, index === 0 && styles.historyLatestText]}>{index === 0 ? "ahora" : `${index * 3}m`}</Text>
                    </View>
                  ))}
                </View>
              </View>

            </>
          ) : null}
        </View>
      </ScrollView>

      <View style={styles.bottomNav}>
        <NavButton label="Evaluar" active={tab === "eval"} onPress={() => setTab("eval")} icon="EC" />
        <NavButton label="Registro" active={tab === "registro"} onPress={() => setTab("registro")} icon="+" />
        <NavButton label="Historial" active={tab === "historial"} onPress={() => setTab("historial")} icon="H" />
      </View>
    </View>
  );
}

function liveReadingToAura(reading: LiveMqttReading): AuraReading {
  return {
    device: reading.device ?? "ESP32-DAQ",
    spo2: Math.round(reading.spo2 ?? 98),
    hr: Math.round(reading.hr ?? 0),
    temp: Number(reading.temp ?? 0),
    gsr_v: Number(reading.gsr_v ?? 0),
    humidity_pct: typeof reading.humidity_pct === "number" ? reading.humidity_pct : undefined,
    raw_topic: reading.topic,
    riesgo_pct: typeof reading.riesgo_pct === "number" ? reading.riesgo_pct : calculateReadingRisk({
      spo2: Number(reading.spo2 ?? 98),
      hr: Number(reading.hr ?? 0),
      temp: Number(reading.temp ?? 0),
      gsr_v: Number(reading.gsr_v ?? 0),
    }),
    tendencia_subiendo: reading.tendencia_subiendo ?? false,
    ts: typeof reading.ts === "number" ? reading.ts : Date.now(),
  };
}
function apiReadingToAura(reading: ApiReading): AuraReading {
  return {
    device: "AURA-01",
    spo2: reading.spo2,
    hr: reading.hr,
    temp: reading.temp,
    gsr_v: reading.gsrVoltage,
    riesgo_pct: reading.riesgoPct,
    tendencia_subiendo: reading.tendenciaSubiendo,
    ts: new Date(reading.createdAt).getTime(),
  };
}

function calculateReadingRisk(reading: Pick<AuraReading, "spo2" | "hr" | "temp" | "gsr_v">) {
  const spo2Points = reading.spo2 < 92 ? 3 : reading.spo2 < 95 ? 2 : reading.spo2 < 97 ? 1 : 0;
  const hrPoints = reading.hr < 50 || reading.hr > 130 ? 3 : reading.hr > 110 ? 2 : reading.hr > 90 || reading.hr < 60 ? 1 : 0;
  const tempPoints = reading.temp < 35 || reading.temp > 39 ? 3 : reading.temp > 38 ? 2 : reading.temp > 37.5 ? 1 : 0;
  const gsrPoints = reading.gsr_v > 2.2 ? 3 : reading.gsr_v > 1.0 ? 1 : 0;
  return Math.round(((spo2Points + hrPoints + tempPoints + gsrPoints) / 12) * 100);
}
function calculateProbabilities(reading: AuraReading, symptoms: Record<SymptomKey, boolean>): Probability[] {
  const fever = reading.temp >= 38 || symptoms.fiebre;
  const dengue = clamp(18 + (fever ? 18 : 0) + yes(symptoms.cefalea, 13) + yes(symptoms.dolor_retroocular, 14) + yes(symptoms.mialgia, 12) + yes(symptoms.erupcion_cutanea, 8) + yes(symptoms.picadura_mosquito_reciente, 12) + (reading.hr > 105 ? 8 : 0));
  const chikungunya = clamp(12 + (fever ? 14 : 0) + yes(symptoms.dolor_articular, 28) + yes(symptoms.mialgia, 9) + yes(symptoms.erupcion_cutanea, 9) + yes(symptoms.fatiga, 7));
  const chagas = clamp(8 + yes(symptoms.contacto_vinchuca, 30) + yes(symptoms.dolor_pecho, 16) + (reading.hr > 105 ? 13 : 0) + (reading.spo2 < 94 ? 8 : 0) + (reading.gsr_v > 2.5 ? 6 : 0));
  return [
    { label: "Dengue", value: dengue, color: "#C0392B" },
    { label: "Chikungunya", value: chikungunya, color: "#D98E2B" },
    { label: "Chagas / cardiaco", value: chagas, color: "#5B4B8A" },
  ].sort((a, b) => b.value - a.value);
}

function yes(value: boolean, points: number) {
  return value ? points : 0;
}

function clamp(value: number) {
  return Math.max(3, Math.min(96, Math.round(value)));
}

function getStatus(reading: AuraReading, topProbability: number) {
  if (reading.spo2 < 92 || topProbability >= 75 || reading.riesgo_pct >= 75) {
    return { title: "Prioridad alta", description: "Revisar signos de alarma y considerar derivacion segun protocolo local.", tone: "alert" as const };
  }
  if (reading.temp >= 38 || reading.hr > 105 || topProbability >= 45) {
    return { title: "Prioridad moderada", description: "Priorizar evaluacion clinica segun los sintomas registrados.", tone: "warn" as const };
  }
  return { title: "Paciente estable", description: "Lecturas dentro de rango para triaje. Continuar seguimiento.", tone: "ok" as const };
}

function buildSpo2History(current: number) {
  return [current, current - 1, current, current + 1, current, current - 2].map((value) => Math.max(80, Math.min(100, value)));
}

function getPriorityMessage(condition: string) {
  if (condition === "Dengue") return "Priorizar evaluacion por posible dengue.";
  if (condition === "Chikungunya") return "Priorizar evaluacion por posible chikungunya.";
  return "Priorizar evaluacion por posible Chagas u origen cardiaco.";
}

function StatusBanner({ title, description, tone }: { title: string; description: string; tone: "ok" | "warn" | "alert" }) {
  const style = tone === "ok" ? styles.okBanner : tone === "warn" ? styles.warnBanner : styles.alertBanner;
  const iconStyle = tone === "ok" ? styles.okText : tone === "warn" ? styles.warnText : styles.alertText;




  return (
    <View style={[styles.statusBanner, style]}>
      <Text style={[styles.statusIcon, iconStyle]}>{tone === "ok" ? "OK" : "!"}</Text>
      <View style={styles.flexOne}>
        <Text style={[styles.statusTitle, iconStyle]}>{title}</Text>
        <Text style={styles.statusDesc}>{description}</Text>
      </View>
    </View>
  );
}

function VitalCard({ title, value, unit, status, color, desktop }: { title: string; value: string; unit: string; status: string; color: string; desktop?: boolean }) {
  const positive = status === "Normal" || status === "Estable";




  return (
    <View style={[styles.vitalCard, desktop && styles.desktopVitalCard]}>
      <View style={[styles.vitalIcon, { backgroundColor: `${color}18` }]}><Text style={[styles.vitalIconText, { color }]}>{title[0]}</Text></View>
      <View style={styles.flexOne}>
        <Text style={styles.vitalName}>{title}</Text>
        <Text style={styles.vitalValue}>{value}<Text style={styles.vitalUnit}> {unit}</Text></Text>
      </View>
      <View style={[styles.statusPill, positive ? styles.okPill : styles.warnPill]}><Text style={[styles.statusPillText, positive ? styles.okText : styles.warnText]}>{status}</Text></View>
    </View>
  );
}

function ProbabilityRow({ probability }: { probability: Probability }) {




  return (
    <View style={styles.probRow}>
      <View style={styles.probRowHead}>
        <Text style={styles.probLabel}>{probability.label}</Text>
        <Text style={styles.probPct}>{probability.value}%</Text>
      </View>
      <View style={styles.probBarBg}><View style={[styles.probBarFill, { width: `${probability.value}%`, backgroundColor: probability.color }]} /></View>
    </View>
  );
}

function ConditionItem({ title, text, tone }: { title: string; text: string; tone: "alert" | "warn" | "info" }) {
  const style = tone === "alert" ? styles.alertBanner : tone === "warn" ? styles.warnBanner : styles.infoBanner;
  const titleStyle = tone === "alert" ? styles.alertText : tone === "warn" ? styles.warnText : styles.infoText;




  return (
    <View style={[styles.conditionItem, style]}>
      <Text style={[styles.conditionBullet, titleStyle]}>+</Text>
      <View style={styles.flexOne}>
        <Text style={[styles.conditionTitle, titleStyle]}>{title}</Text>
        <Text style={styles.conditionDesc}>{text}</Text>
      </View>
    </View>
  );
}

function PatientRow({ patient, index, selected, onSelect, onEdit, onToggle }: { patient: ApiPatient; index: number; selected: boolean; onSelect: () => void; onEdit: () => void; onToggle: () => void }) {
  const active = patient.activo !== false;
  return (
    <View style={[styles.queueItem, selected && styles.queueItemSelected, !active && styles.queueItemInactive]}>
      <Pressable style={styles.patientRowMain} onPress={onSelect}>
        <View style={[styles.queueAvatar, { backgroundColor: active ? avatarColor(index) : "#8B96A3" }]}><Text style={styles.queueAvatarText}>{initials(patient.nombre)}</Text></View>
        <View style={styles.patientInfo}>
          <Text style={styles.queueName}>{patient.nombre}</Text>
          <Text style={styles.queueMeta}>{patient.edad} anos - {formatWeight(patient.pesoKg)} - {patient.comunidad} - {active ? "Activo" : "Inactivo"}</Text>
        </View>
      </Pressable>
      <View style={styles.patientActions}>
        <Pressable style={styles.smallButton} onPress={onEdit}><Text style={styles.smallButtonText}>Editar</Text></Pressable>
        <Pressable style={[styles.smallButton, active ? styles.deactivateButton : styles.activateButton]} onPress={onToggle}><Text style={styles.smallButtonText}>{active ? "Desactivar" : "Activar"}</Text></Pressable>
      </View>
    </View>
  );
}
function NavButton({ label, active, onPress, icon }: { label: string; active: boolean; onPress: () => void; icon: string }) {




  return (
    <Pressable style={styles.navButton} onPress={onPress}>
      <Text style={[styles.navIcon, active && styles.navActive]}>{icon}</Text>
      <Text style={[styles.navText, active && styles.navActive]}>{label}</Text>
      <View style={[styles.navUnderline, active && styles.navUnderlineActive]} />
    </Pressable>
  );
}

function initials(name: string) {
  return name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

function formatWeight(value?: number | null) {
  return typeof value === "number" ? `${value.toFixed(1)} kg` : "peso s/d";
}

function timeAgo(dateValue: string) {
  const minutes = Math.max(1, Math.round((Date.now() - new Date(dateValue).getTime()) / 60000));
  if (minutes < 60) return `hace ${minutes} min`;
  return `hace ${Math.round(minutes / 60)} h`;
}

function avatarColor(index: number) {
  return ["#2F6FED", "#5B4B8A", "#2F855A", "#D98E2B", "#C0392B"][index % 5];
}

const styles = StyleSheet.create({
  appFrame: { flex: 1, backgroundColor: "#0B1420", alignItems: "center" },
  phone: { width: "100%", maxWidth: 430, backgroundColor: "#F4F6F8" },
  desktopPage: { maxWidth: 1180, minHeight: "100%" },
  scrollContent: { paddingBottom: 104 },
  desktopScrollContent: { paddingBottom: 112, paddingHorizontal: 28, paddingTop: 24 },
  header: { backgroundColor: "#101C2E", paddingTop: 22, paddingHorizontal: 20, paddingBottom: 46, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  desktopHeader: { borderRadius: 24, paddingTop: 28, paddingHorizontal: 28, paddingBottom: 28, marginBottom: 0 },
  headerTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 },
  eyebrow: { color: "#8FA3B8", fontSize: 11, fontWeight: "800", letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 4 },
  headerTitle: { color: "#FFFFFF", fontSize: 22, fontWeight: "800" },
  iconButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: "rgba(255,255,255,0.1)", alignItems: "center", justifyContent: "center" },
  iconButtonText: { color: "#FFFFFF", fontSize: 24, fontWeight: "700", marginTop: -2 },
  patientCard: { backgroundColor: "rgba(255,255,255,0.07)", borderColor: "rgba(255,255,255,0.09)", borderWidth: 1, borderRadius: 16, padding: 12, flexDirection: "row", alignItems: "center", gap: 12 },
  patientAvatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#2F6FED", alignItems: "center", justifyContent: "center" },
  patientAvatarText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  patientInfo: { flex: 1, minWidth: 0 },
  patientName: { color: "#FFFFFF", fontWeight: "800", fontSize: 14.5 },
  patientMeta: { color: "#A9B8C7", fontSize: 11.5, marginTop: 2 },
  editButton: { backgroundColor: "#2F6FED", borderRadius: 20, paddingVertical: 7, paddingHorizontal: 14 },
  editButtonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  contentPanel: { backgroundColor: "#F4F6F8", marginTop: -22, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 18, paddingTop: 18 },
  desktopContentPanel: { marginTop: 20, borderRadius: 24, paddingHorizontal: 26, paddingTop: 22, paddingBottom: 22 },
  desktopVitalGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 4 },
  flexOne: { flex: 1, minWidth: 0 },
  statusBanner: { flexDirection: "row", gap: 12, alignItems: "flex-start", borderRadius: 16, padding: 14, marginBottom: 14 },
  okBanner: { backgroundColor: "#DFF5E9" },
  warnBanner: { backgroundColor: "#FDF0D2" },
  alertBanner: { backgroundColor: "#FBE2E0" },
  infoBanner: { backgroundColor: "#E8F1FE" },
  statusIcon: { width: 24, fontWeight: "900", fontSize: 14 },
  statusTitle: { fontWeight: "900", fontSize: 14, marginBottom: 3 },
  statusDesc: { color: "#526170", fontSize: 12.5, lineHeight: 18 },
  okText: { color: "#1E8E5A" },
  warnText: { color: "#B67A16" },
  alertText: { color: "#B23A2E" },
  infoText: { color: "#2C5BB0" },
  vitalCard: { backgroundColor: "#FFFFFF", borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, marginBottom: 10, flexDirection: "row", alignItems: "center", gap: 14, shadowColor: "#101C2E", shadowOpacity: 0.04, shadowRadius: 2, elevation: 1 },
  desktopVitalCard: { width: "48.9%", minWidth: 250, marginBottom: 0 },
  vitalIcon: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  vitalIconText: { fontSize: 18, fontWeight: "900" },
  vitalName: { color: "#6B7784", fontSize: 12.5, fontWeight: "700", marginBottom: 2 },
  vitalValue: { color: "#12212E", fontSize: 24, fontWeight: "900", lineHeight: 28 },
  vitalUnit: { color: "#6B7784", fontSize: 13, fontWeight: "700" },
  statusPill: { borderRadius: 20, paddingVertical: 6, paddingHorizontal: 11 },
  okPill: { backgroundColor: "#DFF5E9" },
  warnPill: { backgroundColor: "#FDF0D2" },
  statusPillText: { fontSize: 12, fontWeight: "800" },
  sectionLabel: { color: "#6B7784", fontSize: 11.5, fontWeight: "900", letterSpacing: 0.6, textTransform: "uppercase", marginTop: 18, marginHorizontal: 2, marginBottom: 10 },
  probMessage: { flexDirection: "row", gap: 12, alignItems: "flex-start", backgroundColor: "#E8F1FE", borderRadius: 14, padding: 14, marginBottom: 10 },
  probIcon: { color: "#2C5BB0", fontWeight: "900", fontSize: 18, width: 20 },
  probTitle: { color: "#12212E", fontSize: 13.5, fontWeight: "900", marginBottom: 3 },
  probDesc: { color: "#6B7784", fontSize: 11.5, lineHeight: 17 },
  probCard: { backgroundColor: "#FFFFFF", borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, marginBottom: 8 },
  messageCard: { backgroundColor: "#FBE2E0", borderRadius: 16, paddingVertical: 16, paddingHorizontal: 16, marginBottom: 14 },
  messageText: { color: "#B23A2E", fontSize: 15, fontWeight: "900", lineHeight: 21 },
  liveStrip: { backgroundColor: "#101C2E", borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 10 },
  liveText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  liveError: { color: "#FDF0D2", fontSize: 11, fontWeight: "700", marginTop: 4 },
  probRow: { marginBottom: 12 },
  probRowHead: { flexDirection: "row", justifyContent: "space-between", marginBottom: 5 },
  probLabel: { color: "#12212E", fontSize: 13, fontWeight: "800" },
  probPct: { color: "#12212E", fontSize: 13, fontWeight: "900", fontFamily: "Courier" },
  probBarBg: { height: 9, borderRadius: 5, backgroundColor: "#F4F6F8", overflow: "hidden" },
  probBarFill: { height: 9, borderRadius: 5 },
  conditionItem: { flexDirection: "row", gap: 10, alignItems: "flex-start", padding: 12, borderRadius: 14, marginBottom: 8 },
  conditionBullet: { width: 16, fontSize: 18, fontWeight: "900" },
  conditionTitle: { fontWeight: "900", fontSize: 13, marginBottom: 2 },
  conditionDesc: { color: "#6B7784", fontSize: 11.5, lineHeight: 17 },
  disclaimer: { flexDirection: "row", gap: 10, alignItems: "flex-start", backgroundColor: "#E8F1FE", borderRadius: 14, padding: 13, marginVertical: 14 },
  disclaimerIcon: { color: "#2C5BB0", fontWeight: "900", width: 17 },
  disclaimerText: { color: "#3A5578", fontSize: 12, lineHeight: 17, flex: 1 },
  bold: { fontWeight: "900", color: "#2C5BB0" },
  ctaButton: { backgroundColor: "#2F6FED", borderRadius: 16, padding: 16, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  ctaDisabled: { opacity: 0.65 },
  ctaText: { color: "#FFFFFF", fontSize: 14.5, fontWeight: "900" },
  secondaryButton: { borderColor: "#2F6FED", borderWidth: 1.5, borderRadius: 14, padding: 12, alignItems: "center", marginTop: 8 },
  secondaryButtonText: { color: "#2F6FED", fontSize: 13, fontWeight: "900" },
  queueItem: { backgroundColor: "#FFFFFF", borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 8, flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1.5, borderColor: "transparent" },
  queueItemInactive: { opacity: 0.62 },
  patientRowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, minWidth: 0 },
  patientActions: { alignItems: "flex-end", gap: 6 },
  smallButton: { backgroundColor: "#2F6FED", borderRadius: 10, paddingVertical: 6, paddingHorizontal: 9 },
  deactivateButton: { backgroundColor: "#B67A16" },
  activateButton: { backgroundColor: "#1E8E5A" },
  smallButtonText: { color: "#FFFFFF", fontSize: 10.5, fontWeight: "900" },
  queueItemSelected: { borderColor: "#2F6FED" },
  queueAvatar: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  queueAvatarText: { color: "#FFFFFF", fontWeight: "900", fontSize: 12.5 },
  queueName: { color: "#12212E", fontSize: 13.5, fontWeight: "800" },
  queueMeta: { color: "#6B7784", fontSize: 11.5, marginTop: 2 },
  queueDot: { width: 9, height: 9, borderRadius: 5 },
  formCard: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 16, marginBottom: 16 },
  input: { backgroundColor: "#F4F6F8", borderColor: "#E7EAEE", borderWidth: 1, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 12, color: "#12212E", fontSize: 14, marginBottom: 10 },
  inputRow: { flexDirection: "row", gap: 10 },
  halfInput: { flex: 1 },
  formError: { color: "#B23A2E", fontSize: 12, fontWeight: "700", marginBottom: 10 },
  helperText: { color: "#6B7784", fontSize: 11.5, marginBottom: 10 },
  symptomChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderColor: "#E7EAEE", borderWidth: 1.5, borderRadius: 20, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: "#FFFFFF" },
  chipSelected: { backgroundColor: "#2F6FED", borderColor: "#2F6FED" },
  chipText: { color: "#12212E", fontSize: 13.5, fontWeight: "700" },
  chipTextSelected: { color: "#FFFFFF" },
  noteInput: { minHeight: 112, textAlignVertical: "top", backgroundColor: "#FFFFFF", borderRadius: 16, padding: 14, color: "#12212E", fontSize: 13, lineHeight: 19, marginBottom: 16 },
  historyCard: { backgroundColor: "#FFFFFF", borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, marginBottom: 14 },
  historyHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 },
  historyTitle: { color: "#6B7784", fontSize: 12.5, fontWeight: "800" },
  historyStat: { color: "#6B7784", fontSize: 11 },
  historyChips: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  historyChip: { backgroundColor: "#F4F6F8", borderRadius: 9, paddingVertical: 7, paddingHorizontal: 9, minWidth: 50, alignItems: "center" },
  historyChipLatest: { backgroundColor: "#101C2E" },
  historyValue: { color: "#12212E", fontFamily: "Courier", fontWeight: "900", fontSize: 13 },
  historyTime: { color: "#6B7784", fontSize: 8.5, marginTop: 2 },
  historyLatestText: { color: "#FFFFFF" },
  historyRow: { borderTopColor: "#E7EAEE", borderTopWidth: 1, paddingVertical: 10 },
  historyRowTitle: { color: "#12212E", fontSize: 12.5, fontWeight: "900", marginBottom: 4 },
  historyRowMeta: { color: "#526170", fontSize: 11.5, lineHeight: 17 },
  historyRowNote: { color: "#2C5BB0", fontSize: 11.5, fontWeight: "700", marginTop: 4 },
  syncPath: { color: "#12212E", fontSize: 13, fontWeight: "900", marginBottom: 10 },
  syncMeta: { color: "#6B7784", fontSize: 12, marginTop: 8 },
  notePreview: { color: "#12212E", fontSize: 13, lineHeight: 19 },
  bottomNav: { position: "absolute", bottom: 0, width: "100%", maxWidth: 1180, backgroundColor: "#FFFFFF", borderTopColor: "#E7EAEE", borderTopWidth: 1, flexDirection: "row", paddingTop: 10, paddingBottom: 14 },
  navButton: { flex: 1, alignItems: "center", gap: 4 },
  navIcon: { color: "#6B7784", fontSize: 13, fontWeight: "900", height: 18 },
  navText: { color: "#6B7784", fontSize: 11, fontWeight: "800" },
  navActive: { color: "#2F6FED" },
  navUnderline: { width: 22, height: 3, borderRadius: 3, backgroundColor: "transparent", marginTop: 2 },
  navUnderlineActive: { backgroundColor: "#2F6FED" },
});






