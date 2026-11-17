import type { AuditEvent } from "@/lib/api/clinical";

export type PrescriptionHistoryKind = "prescribed" | "altered" | "removed";

export type PrescriptionHistoryPayload = {
  name?: string;
  dose?: string;
  doseUnit?: string;
  previousDose?: string;
  previousDoseUnit?: string;
  active?: boolean;
  previousActive?: boolean;
  mode?: string;
  consultationId?: string;
};

export function parseAuditPayload(raw?: string | null): PrescriptionHistoryPayload {
  if (!raw?.trim()) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      name: typeof parsed.name === "string" ? parsed.name : undefined,
      dose: typeof parsed.dose === "string" ? parsed.dose : undefined,
      doseUnit: typeof parsed.doseUnit === "string" ? parsed.doseUnit : undefined,
      previousDose:
        typeof parsed.previousDose === "string" ? parsed.previousDose : undefined,
      previousDoseUnit:
        typeof parsed.previousDoseUnit === "string"
          ? parsed.previousDoseUnit
          : undefined,
      active: typeof parsed.active === "boolean" ? parsed.active : undefined,
      previousActive:
        typeof parsed.previousActive === "boolean" ? parsed.previousActive : undefined,
      mode: typeof parsed.mode === "string" ? parsed.mode : undefined,
      consultationId:
        typeof parsed.consultationId === "string" ? parsed.consultationId : undefined,
    };
  } catch {
    return {};
  }
}

/** Classifica evento de audit de medicação para filtros da timeline. */
export function classifyPrescriptionEvent(event: AuditEvent): PrescriptionHistoryKind {
  if (event.action === "CREATE") return "prescribed";
  if (event.action === "DELETE") return "removed";
  const payload = parseAuditPayload(event.payload);
  if (payload.previousActive === true && payload.active === false) return "removed";
  return "altered";
}

export function prescriptionEventLabel(
  kind: PrescriptionHistoryKind,
  actorRole?: string | null,
): string {
  const byCaregiver = (actorRole ?? "").toUpperCase() === "CAREGIVER";
  switch (kind) {
    case "prescribed":
      return byCaregiver ? "Cuidador incluiu" : "Prescreveu";
    case "altered":
      return byCaregiver ? "Cuidador alterou" : "Alterou";
    case "removed":
      return byCaregiver ? "Cuidador removeu/parou" : "Removeu";
  }
}

export function prescriptionEventDetail(event: AuditEvent): string {
  const payload = parseAuditPayload(event.payload);
  const kind = classifyPrescriptionEvent(event);
  const name = payload.name?.trim() || event.summary?.replace(/^Plano de medicação [^:]+:\s*/i, "") || "Medicação";

  if (kind === "prescribed") {
    const dose = [payload.dose, payload.doseUnit].filter(Boolean).join(" ").trim();
    return dose ? `${name} · ${dose}` : name;
  }
  if (kind === "removed") {
    return event.action === "DELETE" ? `${name} · removida do plano` : `${name} · suspensa`;
  }
  const prev = [payload.previousDose, payload.previousDoseUnit].filter(Boolean).join(" ").trim();
  const next = [payload.dose, payload.doseUnit].filter(Boolean).join(" ").trim();
  if (prev && next && prev !== next) return `${name} · dose ${prev} → ${next}`;
  if (payload.mode) return `${name} · esquema atualizado`;
  return name;
}
