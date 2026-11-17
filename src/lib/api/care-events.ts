import { apiFetch } from "./client";

export type CareEventType = "THERAPY" | "PHYSIO" | "OTHER";
export type CareEventRecurrence = "NONE" | "WEEKDAYS" | "EVERY_N_DAYS";
export type CareEventOccurrenceStatus = "PENDING" | "ATTENDED" | "MISSED" | "RESCHEDULED";

export type CareEvent = {
  id: string;
  patientId: string;
  title: string;
  eventType: CareEventType;
  notes?: string | null;
  startAt: string;
  dueTime?: string | null;
  recurrence: CareEventRecurrence;
  weekdays?: number[];
  intervalDays?: number | null;
  active: boolean;
};

export type CareEventOccurrence = {
  id?: string | null;
  eventId: string;
  patientId: string;
  title: string;
  eventType: CareEventType;
  scheduledAt: string;
  effectiveAt: string;
  status: CareEventOccurrenceStatus;
  observation?: string | null;
};

export function listCareEvents(patientId: string) {
  return apiFetch<CareEvent[]>(`/api/v1/patients/${patientId}/care-events`);
}

export function listCareEventOccurrences(patientId: string, from: string, to: string) {
  const q = new URLSearchParams({ from, to });
  return apiFetch<CareEventOccurrence[]>(
    `/api/v1/patients/${patientId}/care-events/occurrences?${q}`,
  );
}
