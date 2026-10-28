import { apiFetch } from "./client";
import type {
  CaregiverDetail,
  CaregiverInvite,
  CaregiverSummary,
  PatientSummary,
} from "./types";

export function listPatients(q?: string) {
  const params = new URLSearchParams();
  if (q?.trim()) params.set("q", q.trim());
  const qs = params.toString();
  return apiFetch<PatientSummary[]>(`/api/v1/patients${qs ? `?${qs}` : ""}`);
}

export function getPatient(patientId: string) {
  return apiFetch<PatientSummary>(`/api/v1/patients/${patientId}`);
}

export function searchCaregivers(q: string) {
  const params = new URLSearchParams({ q });
  return apiFetch<CaregiverSummary[]>(`/api/v1/caregivers?${params}`);
}

export function getCaregiver(userId: string) {
  return apiFetch<CaregiverDetail>(`/api/v1/caregivers/${userId}`);
}

export function createPatient(body: Record<string, unknown>) {
  return apiFetch<PatientSummary>("/api/v1/patients", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function listCaregiverInvites(patientId: string) {
  return apiFetch<CaregiverInvite[]>(`/api/v1/patients/${patientId}/caregiver-invites`);
}

export function createCaregiverInvite(
  patientId: string,
  body: { email?: string; caregiverUserId?: string },
) {
  return apiFetch<CaregiverInvite>(`/api/v1/patients/${patientId}/caregiver-invites`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function resendCaregiverInvite(patientId: string, inviteId: string) {
  return apiFetch<CaregiverInvite>(
    `/api/v1/patients/${patientId}/caregiver-invites/${inviteId}/resend`,
    { method: "POST" },
  );
}

export type AnalyticsFieldMeta = {
  outcomeCode: string;
  outcomeName: string;
  fieldCode: string;
  fieldLabel: string;
  fieldType: "LIKERT" | "BOOLEAN" | "NUMBER" | "TEXT" | "SCALE" | string;
  likertMin: number | null;
  likertMax: number | null;
};

export type AnalyticsSeriesPoint = {
  at: string;
  cycleId: string;
  outcomeCode: string;
  outcomeName: string;
  fieldCode: string;
  fieldLabel: string;
  fieldType: string;
  valueNumber: number | null;
  valueBoolean: boolean | null;
  valueText: string | null;
};

export type AnalyticsFrequencyPoint = {
  date: string;
  outcomeCode: string;
  outcomeName: string;
  complete: number;
  partial: number;
  late: number;
};

export type AnalyticsMedicationSeries = {
  medicationId: string;
  name: string;
  asPlanned: number;
  skipped: number;
  different: number;
  adhoc: number;
  byDay: Array<{
    date: string;
    asPlanned: number;
    skipped: number;
    different: number;
    adhoc: number;
  }>;
};

export type PatientAnalytics = {
  from: string;
  to: string;
  series: AnalyticsSeriesPoint[];
  frequency: AnalyticsFrequencyPoint[];
  medications: AnalyticsMedicationSeries[];
  fields: AnalyticsFieldMeta[];
};

export function getPatientAnalytics(
  patientId: string,
  params?: {
    from?: string;
    to?: string;
    outcomeCodes?: string[];
    fieldCodes?: string[];
    medicationIds?: string[];
  },
) {
  const qs = new URLSearchParams();
  if (params?.from) qs.set("from", params.from);
  if (params?.to) qs.set("to", params.to);
  if (params?.outcomeCodes?.length) qs.set("outcomeCodes", params.outcomeCodes.join(","));
  if (params?.fieldCodes?.length) qs.set("fieldCodes", params.fieldCodes.join(","));
  if (params?.medicationIds?.length) qs.set("medicationIds", params.medicationIds.join(","));
  const suffix = qs.toString() ? `?${qs}` : "";
  return apiFetch<PatientAnalytics>(`/api/v1/patients/${patientId}/analytics/series${suffix}`);
}

export type MedicationTimelineKind = "PRESCRIBED" | "UPDATED" | "DEACTIVATED";

export type MedicationTimelineEvent = {
  at: string;
  medicationId: string;
  name: string;
  kind: MedicationTimelineKind;
  summary: string;
  dose?: string | null;
  previousDose?: string | null;
};

export type MedicationTimeline = {
  events: MedicationTimelineEvent[];
};

export function getMedicationTimeline(patientId: string, from?: string, to?: string) {
  const qs = new URLSearchParams();
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  const suffix = qs.toString() ? `?${qs}` : "";
  return apiFetch<MedicationTimeline>(
    `/api/v1/patients/${patientId}/analytics/medication-timeline${suffix}`,
  );
}
