let activeMonitoringPatientId: string | undefined;

export function setActiveMonitoringPatientId(patientId: string) {
  activeMonitoringPatientId = patientId;
}

export function getActiveMonitoringPatientId() {
  return activeMonitoringPatientId;
}