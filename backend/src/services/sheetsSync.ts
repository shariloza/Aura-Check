import { google } from "googleapis";
import type { Patient, Reading } from "@prisma/client";

let warnedMissingConfig = false;

export async function mirrorReadingToSheets(patient: Patient, reading: Reading) {
  const spreadsheetId = process.env.GOOGLE_SHEETS_ID;
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!spreadsheetId || !clientEmail || !privateKey) {
    if (!warnedMissingConfig) {
      warnedMissingConfig = true;
      console.log("[sheets] Google Sheets no configurado; se omite espejo para demo local.");
    }
    return;
  }

  const auth = new google.auth.JWT({
    email: clientEmail,
    key: privateKey,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  const sheets = google.sheets({ version: "v4", auth });
  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: "Lecturas!A:K",
    valueInputOption: "USER_ENTERED",
    requestBody: {
      values: [
        [
          new Date().toISOString(),
          patient.ficha,
          patient.nombre,
          patient.edad,
          patient.comunidad,
          reading.spo2,
          reading.hr,
          reading.temp,
          reading.gsrVoltage,
          reading.riesgoPct,
          reading.tendenciaSubiendo ? "subiendo" : "estable",
        ],
      ],
    },
  });
}
