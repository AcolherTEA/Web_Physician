"use client";

import { X } from "lucide-react";
import { useEffect } from "react";

import { Badge, Button } from "@/components/ui";
import type { Administration } from "@/lib/api/clinical";
import { adminStatusBadge, adminStatusLabel } from "@/lib/display-status";
import { formatDateTimePt } from "@/lib/fortaleza-date";

type Props = {
  admin: Administration | null;
  open: boolean;
  onClose: () => void;
};

function formatWhen(iso?: string | null) {
  if (!iso) return "—";
  return formatDateTimePt(iso);
}

function varianceLabel(flag: string) {
  switch (flag.toUpperCase()) {
    case "LATE":
      return "Com atraso";
    case "ON_TIME":
      return "No horário";
    case "DOSE_CHANGED":
    case "DIFFERENT_DOSE":
    case "DOSE":
    case "OFF_PRESCRIPTION":
      return "Dose diferente";
    default:
      return flag;
  }
}

function normalizeDoseText(dose?: string | null) {
  let text = (dose ?? "").trim().toLowerCase().replace(/,/g, ".").replace(/\s+/g, " ");
  if (!text) return "";
  const units = [
    "mg",
    "ml",
    "g",
    "mcg",
    "gotas",
    "cápsulas",
    "capsulas",
    "comprimidos",
    "sachês",
    "saches",
    "ui",
    "jatos",
  ];
  for (const u of units) {
    if (text.endsWith(` ${u}`)) {
      text = text.slice(0, -(u.length + 1)).trim();
      break;
    }
  }
  return text;
}

function dosesLookEqual(prescribed?: string | null, actual?: string | null) {
  const p = normalizeDoseText(prescribed);
  const a = normalizeDoseText(actual);
  return !!p && !!a && p === a;
}

function DetailRow({ label, value, emphasize }: { label: string; value: string; emphasize?: boolean }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd
        className={`text-sm ${emphasize ? "font-semibold text-text-strong" : "text-text-strong"}`}
      >
        {value}
      </dd>
    </div>
  );
}

export function AdministrationDetailModal({ admin, open, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open || !admin) return null;

  const kind = admin.status === "ADHOC" ? "Avulsa" : "Prescrita";
  const prescribed = (admin.medicationDose || "").trim() || "—";
  const actual = (admin.actualDose || "").trim();
  const isDifferent = admin.status === "DIFFERENT";
  const sameAmount = dosesLookEqual(prescribed, actual);
  const doseChanged =
    isDifferent && !sameAmount && (actual.length > 0 || prescribed !== "—");
  const flags = (admin.varianceFlags ?? []).filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal
      aria-labelledby="admin-detail-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        aria-label="Fechar"
        onClick={onClose}
      />
      <div className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-line bg-card shadow-2xl sm:rounded-3xl">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Detalhe da administração
            </p>
            <h2
              id="admin-detail-title"
              className="mt-1 font-display text-xl font-semibold text-text-strong"
            >
              {admin.medicationName || "Medicamento"}
            </h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge variant={kind === "Avulsa" ? "default" : "muted"}>{kind}</Badge>
              <Badge variant={adminStatusBadge(admin.status)}>
                {adminStatusLabel(admin.status)}
              </Badge>
            </div>
          </div>
          <Button type="button" variant="ghost" onClick={onClose} aria-label="Fechar" className="shrink-0">
            <X size={18} />
          </Button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <dl className="space-y-3">
            <DetailRow label="Prescrito" value={prescribed} />
            <DetailRow
              label="Administrado"
              value={
                admin.status === "SKIPPED"
                  ? "Não administrado (pulada)"
                  : actual || (isDifferent ? "Dose diferente (não informada)" : prescribed)
              }
              emphasize={doseChanged || admin.status === "SKIPPED"}
            />
            {doseChanged ? (
              <div className="rounded-2xl border border-danger/25 bg-danger-soft/60 px-3 py-2.5 text-sm text-text-strong">
                Dose registrada diferente da prescrita
                {prescribed !== "—" && actual
                  ? `: ${prescribed} → ${actual}`
                  : prescribed !== "—" && !actual
                    ? ` (prescrito: ${prescribed})`
                    : "."}
              </div>
            ) : null}
            {isDifferent && sameAmount ? (
              <div className="rounded-2xl border border-line bg-soft/80 px-3 py-2.5 text-sm text-muted">
                Marcada como diferente, mas o valor coincide com o prescrito
                {prescribed !== "—" ? ` (${prescribed})` : ""}.
              </div>
            ) : null}
            <DetailRow label="Horário previsto" value={formatWhen(admin.plannedAt)} />
            <DetailRow label="Horário registrado" value={formatWhen(admin.administeredAt)} />
            {flags.length > 0 ? (
              <div className="grid gap-1 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-3">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Observações de horário
                </dt>
                <dd className="flex flex-wrap gap-1.5">
                  {flags.map((f) => (
                    <Badge key={f} variant="pending">
                      {varianceLabel(f)}
                    </Badge>
                  ))}
                </dd>
              </div>
            ) : null}
            <DetailRow
              label="Notas do cuidador"
              value={(admin.actualNotes || "").trim() || "—"}
            />
          </dl>
        </div>
      </div>
    </div>
  );
}
