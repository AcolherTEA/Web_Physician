import { apiFetch, apiFetchRaw } from "./client";
import { appendPageParams, type PageResponse } from "./pagination";

export type MedicationCourseType = "CONTINUOUS" | "FIXED_DAYS";

export type Medication = {
  id: string;
  name: string;
  dose?: string | null;
  doseUnit?: string | null;
  notes?: string | null;
  active: boolean;
  courseType?: MedicationCourseType | null;
  durationDays?: number | null;
  startsAt?: string | null;
  endsAt?: string | null;
  source?: string | null;
  prescribedBy?: string | null;
  scheduleMode?: string | null;
  timesPerDay?: number | null;
  intervalHours?: number | null;
  anchorTime?: string | null;
  nextDueAt?: string | null;
  periods?: string[] | null;
  times?: string[] | null;
  schedule?: Array<{ id: string; dueTime: string; periodOfDay?: string | null }>;
  createdAt?: string | null;
  updatedAt?: string | null;
  originConsultationId?: string | null;
  lastConsultationId?: string | null;
};

export type Administration = {
  id: string;
  patientId?: string | null;
  medicationId?: string | null;
  plannedTimeId?: string | null;
  plannedAt?: string | null;
  administeredAt: string;
  status: string;
  varianceFlags?: string[] | null;
  medicationName?: string | null;
  medicationDose?: string | null;
  actualDose?: string | null;
  actualNotes?: string | null;
  recordedBy?: string | null;
};

export type PatientInsights = {
  from: string;
  to: string;
  diary: {
    complete: number;
    partial: number;
    pendingOrLate: number;
    completionRate: number;
  };
  byOutcome: Array<{
    outcomeCode: string;
    outcomeName: string;
    completeCount: number;
    partialCount: number;
    lateCount: number;
    totalCycles: number;
  }>;
  medicationAdherence: {
    activePrescriptions: number;
    asPlanned: number;
    skipped: number;
    different: number;
    adhoc: number;
  };
  /** Ciclos ADHOC CRISIS no diário. */
  crisisDiaryCount: number;
  /** Alertas “alertar rede”. */
  crisisAlertCount: number;
  intercurrenceCount: number;
};

export type AttentionItem = {
  patientId: string;
  code: string;
  fullName: string;
  profileStatus: string;
  reasons: string[];
  lateDiaryCount: number;
  crisisDiaryCount7d: number;
  crisisAlertCount7d: number;
  skippedMeds7d: number;
};

export type Continuity = {
  outcomeCode: string;
  outcomeName: string;
  cadence?: string | null;
  from: string;
  to: string;
  slots: Array<{
    periodStart: string;
    periodEnd: string;
    fillStatus: string;
    late: boolean;
    editable?: boolean;
    interrupted?: boolean;
    cycleId?: string | null;
  }>;
};

export type AttachmentMeta = {
  id: string;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  entityType?: string | null;
  entityId?: string | null;
  createdAt: string;
};

export type AuditEvent = {
  id: string;
  occurredAt: string;
  actorUserId?: string | null;
  actorRole?: string | null;
  patientId?: string | null;
  entityType: string;
  entityId?: string | null;
  action: string;
  summary?: string | null;
  /** JSON string com detalhes (dose, active, etc.). */
  payload?: string | null;
};

export type ClinicalNote = {
  id: string;
  body: string;
  authorName?: string | null;
  createdAt: string;
};

export type SaveMedicationBody = {
  name: string;
  dose?: string;
  doseUnit?: string;
  notes?: string;
  active?: boolean;
  courseType?: MedicationCourseType;
  durationDays?: number;
  startsAt?: string;
  scheduleMode: string;
  times?: string[];
  timesPerDay?: number;
  intervalHours?: number;
  anchorTime?: string;
  periods?: string[];
  consultationId?: string;
};

export function listMedications(patientId: string) {
  return apiFetch<Medication[]>(`/api/v1/patients/${patientId}/medications`);
}

export function saveMedication(patientId: string, body: SaveMedicationBody, medicationId?: string) {
  if (medicationId) {
    return apiFetch<Medication>(`/api/v1/patients/${patientId}/medications/${medicationId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  }
  return apiFetch<Medication>(`/api/v1/patients/${patientId}/medications`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function deleteMedication(patientId: string, medicationId: string) {
  return apiFetch<void>(`/api/v1/patients/${patientId}/medications/${medicationId}`, {
    method: "DELETE",
  });
}

export function listAdministrations(
  patientId: string,
  from?: string,
  to?: string,
  paging?: { page?: number; size?: number },
) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  appendPageParams(params, paging?.page, paging?.size);
  const q = params.toString();
  return apiFetch<PageResponse<Administration>>(
    `/api/v1/patients/${patientId}/medications/administrations${q ? `?${q}` : ""}`,
  );
}

export function getInsights(patientId: string, from?: string, to?: string) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const q = params.toString();
  return apiFetch<PatientInsights>(`/api/v1/patients/${patientId}/insights${q ? `?${q}` : ""}`);
}

export function getAttentionInbox(patientId?: string) {
  const q = patientId ? `?patientId=${encodeURIComponent(patientId)}` : "";
  return apiFetch<AttentionItem[]>(`/api/v1/attention${q}`);
}

export function getOutcomeContinuity(patientId: string, outcomeCode: string, from?: string, to?: string) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const q = params.toString();
  return apiFetch<Continuity>(
    `/api/v1/patients/${patientId}/outcomes/${encodeURIComponent(outcomeCode)}/continuity${q ? `?${q}` : ""}`,
  );
}

export type DiaryHistoryItem = {
  cycleId: string;
  outcomeCode: string;
  outcomeName: string;
  uiColor?: string | null;
  cadence?: string | null;
  periodStart: string;
  periodEnd: string;
  fillStatus: string;
  late: boolean;
  savedAt?: string | null;
};

export type DiaryFieldAnswer = {
  code: string;
  label: string;
  fieldType: string;
  required: boolean;
  likertMin?: number | null;
  likertMax?: number | null;
  likertMinLabel?: string | null;
  likertMaxLabel?: string | null;
  text?: string | null;
  boolValue?: boolean | null;
  numberValue?: number | null;
};

export type DiaryQuestion = {
  code: string;
  prompt: string;
  required: boolean;
  fields: DiaryFieldAnswer[];
};

export type DiaryOutcomeCard = {
  outcomeCode: string;
  outcomeName: string;
  uiColor?: string | null;
  cadence?: string | null;
  periodStart: string;
  periodEnd: string;
  fillStatus: string;
  late: boolean;
  cycleId?: string | null;
  savedAt?: string | null;
  questions: DiaryQuestion[];
};

export type DiaryBoard = {
  date: string;
  items: DiaryOutcomeCard[];
};

export type AdhocOutcome = {
  outcomeCode: string;
  outcomeName: string;
  uiColor?: string | null;
  questions: DiaryQuestion[];
  events: Array<{
    cycleId: string;
    date: string;
    fillStatus: string;
    savedAt?: string | null;
    questions: DiaryQuestion[];
  }>;
};

export function listDiaryHistory(
  patientId: string,
  outcomeCode?: string,
  from?: string,
  to?: string,
  paging?: { page?: number; size?: number },
) {
  const params = new URLSearchParams();
  if (outcomeCode) params.set("outcomeCode", outcomeCode);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  appendPageParams(params, paging?.page, paging?.size);
  const q = params.toString();
  return apiFetch<PageResponse<DiaryHistoryItem>>(
    `/api/v1/patients/${patientId}/diary/history${q ? `?${q}` : ""}`,
  );
}

export function getDiaryBoard(patientId: string, date?: string) {
  const params = new URLSearchParams();
  if (date) params.set("date", date);
  const q = params.toString();
  return apiFetch<DiaryBoard>(`/api/v1/patients/${patientId}/diary${q ? `?${q}` : ""}`);
}

export function getDiaryCycle(patientId: string, cycleId: string) {
  return apiFetch<DiaryOutcomeCard>(
    `/api/v1/patients/${patientId}/diary/cycles/${encodeURIComponent(cycleId)}`,
  );
}

export function listAdhocOutcomes(patientId: string) {
  return apiFetch<AdhocOutcome[]>(`/api/v1/patients/${patientId}/adhoc-outcomes`);
}

export function listAttachments(patientId: string, entityType?: string) {
  const params = new URLSearchParams();
  if (entityType) params.set("entityType", entityType);
  const q = params.toString();
  return apiFetch<AttachmentMeta[]>(`/api/v1/patients/${patientId}/attachments${q ? `?${q}` : ""}`);
}

export async function downloadAttachment(patientId: string, attachmentId: string, fileName: string) {
  const response = await apiFetchRaw(
    `/api/v1/patients/${patientId}/attachments/${attachmentId}/download`,
  );
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function listAudit(
  patientId: string,
  params?: { from?: string; to?: string; entityType?: string },
) {
  const qs = new URLSearchParams();
  if (params?.from) qs.set("from", params.from);
  if (params?.to) qs.set("to", params.to);
  if (params?.entityType) qs.set("entityType", params.entityType);
  const q = qs.toString();
  return apiFetch<AuditEvent[]>(`/api/v1/patients/${patientId}/audit${q ? `?${q}` : ""}`);
}

export function listClinicalNotes(patientId: string) {
  return apiFetch<ClinicalNote[]>(`/api/v1/patients/${patientId}/clinical-notes`);
}

export function createClinicalNote(patientId: string, body: string) {
  return apiFetch<ClinicalNote>(`/api/v1/patients/${patientId}/clinical-notes`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
}

export function deleteClinicalNote(patientId: string, noteId: string) {
  return apiFetch<void>(`/api/v1/patients/${patientId}/clinical-notes/${noteId}`, {
    method: "DELETE",
  });
}

export type OutcomeCatalogField = {
  code: string;
  label: string;
  fieldType: string;
  required: boolean;
  sortOrder: number;
  likertMin: number | null;
  likertMax: number | null;
  likertMinLabel: string | null;
  likertMaxLabel: string | null;
};

export type OutcomeCatalogItem = {
  code: string;
  name: string;
  description?: string | null;
  uiColor?: string | null;
  mandatory?: boolean;
  defaultCadence?: string | null;
  defaultWeekday?: number | null;
  defaultDueDay?: number | null;
  defaultDueTime?: string | null;
  questions: Array<{
    code: string;
    prompt: string;
    sortOrder: number;
    fields: OutcomeCatalogField[];
  }>;
};

export type OutcomeMonitor = {
  outcomeCode: string;
  outcomeName?: string | null;
  cadence: string;
  weekday?: number | null;
  dueDayOfMonth?: number | null;
  dueTime?: string | null;
  active: boolean;
  mandatory?: boolean;
};

export type SaveOutcomeMonitorItem = {
  outcomeCode: string;
  cadence: string;
  weekday?: number | null;
  dueDayOfMonth?: number | null;
  dueTime?: string | null;
  active: boolean;
};

export function listOutcomeCatalog() {
  return apiFetch<OutcomeCatalogItem[]>("/api/v1/outcomes");
}

export function listOutcomeMonitors(patientId: string) {
  return apiFetch<OutcomeMonitor[]>(`/api/v1/patients/${patientId}/outcome-monitors`);
}

export function saveOutcomeMonitors(patientId: string, monitors: SaveOutcomeMonitorItem[]) {
  return apiFetch<OutcomeMonitor[]>(`/api/v1/patients/${patientId}/outcome-monitors`, {
    method: "PUT",
    body: JSON.stringify({ monitors }),
  });
}
