# Aura-Check

App movil y backend para demo de triaje rural con ESP32, MQTT y persistencia clinica.

## Fase 1: mobile

La carpeta `mobile/` contiene una app Expo + TypeScript que se conecta al broker publico de HiveMQ por WebSocket y escucha el topico:

```text
aura-check/tarija/triaje
```

Formato esperado:

```json
{
  "device": "AURA-01",
  "spo2": 96,
  "hr": 88,
  "temp": 37.4,
  "gsr_v": 2.4,
  "riesgo_pct": 81,
  "tendencia_subiendo": true,
  "ts": 1234567
}
```

### Ejecutar mobile

```bash
cd mobile
npm install
npm run start
```

## Fase 2: backend

La carpeta `backend/` contiene un servidor Node.js + TypeScript con Express, Prisma/PostgreSQL y un suscriptor MQTT al mismo topico del ESP32.

### Variables

```bash
cd backend
copy .env.example .env
```

Edita `DATABASE_URL` si tu PostgreSQL usa otro usuario, clave o puerto.

### Ejecutar backend

```bash
cd backend
npm install
npm run prisma:generate
npm run prisma:push
npm run dev
```

### Endpoints

- `GET /health`
- `GET /patients`
- `POST /patients`
- `GET /patients/:id/readings`
- `POST /patients/:id/notes`
- `POST /readings/preview`

El firmware publica lecturas por MQTT y el backend las persiste. Como el payload del ESP32 no incluye paciente, para la demo se asocian a `AURA_ACTIVE_PATIENT_ID` si existe; si no, al paciente mas reciente registrado hoy.

> Nota de privacidad: HiveMQ publico sirve para la demo del hackaton. Para datos clinicos reales se debe migrar a un broker privado, por ejemplo Mosquitto con listener WebSocket y TLS.
