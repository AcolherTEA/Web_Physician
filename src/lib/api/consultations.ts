import { apiFetch, apiFetchRaw } from "./client";
import type { Medication } from "./clinical";
import { appendPageParams, type PageResponse } from "./pagination";

export type ConsultationStatus = "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export type ConsultationCareSite = {
  id: string;
  organizationId: string;
  organizationName?: string | null;
  name: string;
  addressLine?: string | null;
  city?: string | null;
  state?: string | null;
  phone?: string | null;
};

export type Consultation = {
  id: string;
  patientId: string;
  patientName?: string | null;
  patientCode?: string | null;
  physicianUserId: string;
  physicianName?: string | null;
  careSiteId?: string | null;
  careSite?: ConsultationCareSite | null;
  status: ConsultationStatus;
  title?: string | null;
  scheduledAt?: string | null;
  scheduledEndAt?: string | null;
  startedAt?: string | null;
  endedAt?: string | null;
  anamnesis?: string | null;
  recommendations?: string | null;
  clinicalNotes?: string | null;
  createdAt: string;
  updatedAt: string;
  prescriptions?: Medication[];
};

export type CreateConsultationBody = {
  startNow?: boolean;
  scheduledAt?: string;
  scheduledEndAt?: string;
  careSiteId: string;
  title?: string;
  anamnesis?: string;
  recommendations?: string;
  clinicalNotes?: string;
};

export type UpdateConsultationBody = {
  scheduledAt?: string;
  scheduledEndAt?: string;
  careSiteId?: string;
  title?: string;
  anamnesis?: string;
  recommendations?: string;
  clinicalNotes?: string;
};

export function listConsultations(
  patientId: string,
  params?: { page?: number; size?: number },
) {
  const search = new URLSearchParams();
  appendPageParams(search, params?.page, params?.size);
  const qs = search.toString();
  return apiFetch<PageResponse<Consultation>>(
    `/api/v1/patients/${patientId}/consultations${qs ? `?${qs}` : ""}`,
  );
}

export function listMyConsultations(fromIso: string, toIso: string) {
  const params = new URLSearchParams({ from: fromIso, to: toIso });
  return apiFetch<Consultation[]>(`/api/v1/me/consultations?${params}`);
}

export function getConsultation(patientId: string, consultationId: string) {
  return apiFetch<Consultation>(`/api/v1/patients/${patientId}/consultations/${consultationId}`);
}

export function createConsultation(patientId: string, body: CreateConsultationBody) {
  return apiFetch<Consultation>(`/api/v1/patients/${patientId}/consultations`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateConsultation(
  patientId: string,
  consultationId: string,
  body: UpdateConsultationBody,
) {
  return apiFetch<Consultation>(`/api/v1/patients/${patientId}/consultations/${consultationId}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export function startConsultation(patientId: string, consultationId: string) {
  return apiFetch<Consultation>(
    `/api/v1/patients/${patientId}/consultations/${consultationId}/start`,
    { method: "POST" },
  );
}

export function revertStartConsultation(patientId: string, consultationId: string) {
  return apiFetch<Consultation>(
    `/api/v1/patients/${patientId}/consultations/${consultationId}/revert-start`,
    { method: "POST" },
  );
}

export function completeConsultation(patientId: string, consultationId: string) {
  return apiFetch<Consultation>(
    `/api/v1/patients/${patientId}/consultations/${consultationId}/complete`,
    { method: "POST" },
  );
}

export function cancelConsultation(patientId: string, consultationId: string) {
  return apiFetch<Consultation>(
    `/api/v1/patients/${patientId}/consultations/${consultationId}/cancel`,
    { method: "POST" },
  );
}

export function reopenConsultation(patientId: string, consultationId: string) {
  return apiFetch<Consultation>(
    `/api/v1/patients/${patientId}/consultations/${consultationId}/reopen`,
    { method: "POST" },
  );
}

export async function uploadConsultationAttachment(
  patientId: string,
  consultationId: string,
  file: File,
) {
  const form = new FormData();
  form.append("file", file);
  const params = new URLSearchParams({
    entityType: "CONSULTATION",
    entityId: consultationId,
  });
  const res = await apiFetchRaw(`/api/v1/patients/${patientId}/attachments?${params}`, {
    method: "POST",
    body: form,
  });
  return res.json() as Promise<{ id: string; originalName: string }>;
}
