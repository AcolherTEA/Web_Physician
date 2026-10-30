import { apiFetch } from "./client";
import { appendPageParams, type PageResponse } from "./pagination";
import type {
  AllergyType,
  AutismSupportLevel,
  ClinicalCatalogCategory,
} from "@/lib/clinical-labels";
import type {
  CaregiverDetail,
  CaregiverInvite,
  CaregiverSummary,
  PatientSummary,
} from "./types";

export type ClinicalCatalogItem = {
  id: string;
  category: ClinicalCatalogCategory;
  code: string;
  name: string;
  description?: string | null;
};

export type ClinicalTrait = {
  id?: string;
  catalogCode?: string | null;
  catalogName?: string | null;
  customLabel?: string | null;
  category?: ClinicalCatalogCategory | null;
  notes?: string | null;
  observedFrom?: string | null;
};

export type Allergy = {
  id?: string;
  allergyType: AllergyType;
  substance: string;
  reactionNotes?: string | null;
  observedFrom?: string | null;
};

export type ClinicalProfile = {
  diagnosisConfirmed: boolean;
  diagnosisDate?: string | null;
  autismSupportLevel: AutismSupportLevel;
};

export type PatientDetail = PatientSummary & {
  ageYears?: number | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  emergencyContactRelation?: string | null;
  notes?: string | null;
  clinicalProfile?: ClinicalProfile | null;
  clinicalTraits?: ClinicalTrait[];
  allergies?: Allergy[];
  missingFields?: string[];
  lockedFields?: string[];
};

export type ClinicalTraitBody = {
  catalogCode?: string | null;
  category?: ClinicalCatalogCategory | null;
  customLabel?: string | null;
  notes?: string | null;
  observedFrom?: string | null;
};

export type AllergyBody = {
  allergyType: AllergyType;
  substance: string;
  reactionNotes?: string | null;
  observedFrom?: string | null;
};

export type UpdatePatientBody = {
  fullName: string;
  birthDate: string;
  municipality: string;
  sex: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation?: string | null;
  notes?: string | null;
  clinicalProfile: {
    diagnosisConfirmed: boolean;
    diagnosisDate?: string | null;
    autismSupportLevel: AutismSupportLevel;
  };
  clinicalTraits: ClinicalTraitBody[];
  allergies: AllergyBody[];
};

export type ListPatientsParams = {
  q?: string;
  page?: number;
  size?: number;
};

export function listPatients(params?: string | ListPatientsParams) {
  const search = new URLSearchParams();
  if (typeof params === "string") {
    if (params.trim()) search.set("q", params.trim());
  } else if (params) {
    if (params.q?.trim()) search.set("q", params.q.trim());
    appendPageParams(search, params.page, params.size);
  }
  const qs = search.toString();
  return apiFetch<PageResponse<PatientSummary>>(`/api/v1/patients${qs ? `?${qs}` : ""}`);
}

export function getPatient(patientId: string) {
  return apiFetch<PatientDetail>(`/api/v1/patients/${patientId}`);
}

export function updatePatient(patientId: string, body: UpdatePatientBody) {
  return apiFetch<PatientDetail>(`/api/v1/patients/${patientId}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export function listClinicalCatalog(category?: ClinicalCatalogCategory) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  const qs = params.toString();
  return apiFetch<ClinicalCatalogItem[]>(
    `/api/v1/clinical-catalog${qs ? `?${qs}` : ""}`,
  );
}

export type CaregiverSearchParams = {
  q?: string;
  name?: string;
  email?: string;
  cpf?: string;
};

export function searchCaregivers(qOrParams: string | CaregiverSearchParams) {
  const params = new URLSearchParams();
  if (typeof qOrParams === "string") {
    if (qOrParams.trim()) params.set("q", qOrParams.trim());
  } else {
    if (qOrParams.q?.trim()) params.set("q", qOrParams.q.trim());
    if (qOrParams.name?.trim()) params.set("name", qOrParams.name.trim());
    if (qOrParams.email?.trim()) params.set("email", qOrParams.email.trim());
    if (qOrParams.cpf?.trim()) {
      const digits = qOrParams.cpf.replace(/\D/g, "");
      if (digits) params.set("cpf", digits);
    }
  }
  const qs = params.toString();
  return apiFetch<CaregiverSummary[]>(`/api/v1/caregivers${qs ? `?${qs}` : ""}`);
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

export type DiaryFill = {
  expected: number;
  filled: number;
};

export type PatientAnalytics = {
  from: string;
  to: string;
  series: AnalyticsSeriesPoint[];
  frequency: AnalyticsFrequencyPoint[];
  diaryFill: DiaryFill;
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
