"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useMemo, useState } from "react";
import { useParams } from "next/navigation";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageSkeleton, QueryErrorState, Skeleton } from "@/components/skeleton";
import { useToast } from "@/components/toast";
import {
  Badge,
  Button,
  EmptyState,
  Field,
  PageHeader,
  SegmentedControl,
  SoftSelect,
} from "@/components/ui";
import {
  deleteMedication,
  listAdministrations,
  listAudit,
  listMedications,
  saveMedication,
  type AuditEvent,
  type Medication,
} from "@/lib/api/clinical";
import { friendlyError } from "@/lib/api/client";
import { MAX_PAGE_SIZE, pageContent } from "@/lib/api/pagination";
import { adminStatusBadge, adminStatusLabel } from "@/lib/display-status";
import { daysAgoKeyFortaleza, formatDateTimePt, todayKeyFortaleza } from "@/lib/fortaleza-date";
import { formatCourseLabel, formatDoseDisplay, scheduleModeLabel } from "@/lib/medication-schedule";
import {
  classifyPrescriptionEvent,
  parseAuditPayload,
  prescriptionEventDetail,
  prescriptionEventLabel,
  type PrescriptionHistoryKind,
} from "@/lib/prescription-history";
import { useAuthStore } from "@/stores/auth-store";

const DOSE_UNITS = ["ML", "MG", "G", "MCG", "DROP", "CAPSULE", "TABLET", "SACHET", "IU", "PUFF", "OTHER"];
const PERIOD_DAYS = 30;
const HISTORY_LOOKBACK_DAYS = 365;

type EventFilter = "all" | PrescriptionHistoryKind;

export default function MedicationsPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState("");
  const [dose, setDose] = useState("");
  const [doseUnit, setDoseUnit] = useState("MG");
  const [notes, setNotes] = useState("");
  const [times, setTimes] = useState("08:00,20:00");
  const [deleteTarget, setDeleteTarget] = useState<Medication | null>(null);
  const [eventFilter, setEventFilter] = useState<EventFilter>("all");
  const [medicationFilter, setMedicationFilter] = useState<string>("all");

  const from = daysAgoKeyFortaleza(PERIOD_DAYS);
  const to = todayKeyFortaleza();
  const historyFrom = daysAgoKeyFortaleza(HISTORY_LOOKBACK_DAYS);

  const meds = useQuery({
    queryKey: ["medications", patientId],
    queryFn: () => listMedications(patientId),
    enabled: !!session && !!patientId,
  });
  const admins = useQuery({
    queryKey: ["administrations", patientId, from, to],
    queryFn: () => listAdministrations(patientId, from, to, { size: MAX_PAGE_SIZE }),
    enabled: !!session && !!patientId,
  });
  const historyQuery = useQuery({
    queryKey: ["prescription-history", patientId, historyFrom, to],
    queryFn: () =>
      listAudit(patientId, {
        from: historyFrom,
        to,
        entityType: "patient_medication",
      }),
    enabled: !!session && !!patientId,
  });

  const create = useMutation({
    mutationFn: () =>
      saveMedication(patientId, {
        name: name.trim(),
        dose: dose.trim() || undefined,
        doseUnit,
        notes: notes.trim() || undefined,
        active: true,
        scheduleMode: "FIXED_TIMES",
        times: times
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      }),
    onSuccess: async () => {
      setName("");
      setDose("");
      setNotes("");
      toast.success("Medicamento adicionado.");
      await queryClient.invalidateQueries({ queryKey: ["medications", patientId] });
      await queryClient.invalidateQueries({ queryKey: ["prescription-history", patientId] });
    },
    onError: (err) => toast.error(friendlyError(err)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteMedication(patientId, id),
    onSuccess: async () => {
      setDeleteTarget(null);
      toast.success("Medicamento removido.");
      await queryClient.invalidateQueries({ queryKey: ["medications", patientId] });
      await queryClient.invalidateQueries({ queryKey: ["prescription-history", patientId] });
    },
    onError: (err) => toast.error(friendlyError(err)),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  const adminRows = pageContent(admins.data);
  const adherence = summarizeAdherence(adminRows);
  const truncated = (admins.data?.totalElements ?? 0) > adminRows.length;

  const historyEvents = historyQuery.data ?? [];
  const medicationOptions = useMemo(
    () => buildMedicationFilterOptions(meds.data ?? [], historyEvents),
    [meds.data, historyEvents],
  );
  const filteredHistory = useMemo(() => {
    return historyEvents.filter((event) => {
      const kind = classifyPrescriptionEvent(event);
      if (eventFilter !== "all" && kind !== eventFilter) return false;
      if (medicationFilter !== "all" && event.entityId !== medicationFilter) return false;
      return true;
    });
  }, [historyEvents, eventFilter, medicationFilter]);

  if (meds.isLoading) return <PageSkeleton variant="list" />;
  if (meds.error) {
    return (
      <QueryErrorState
        message={friendlyError(meds.error)}
        onRetry={() => void meds.refetch()}
      />
    );
  }

  return (
    <div>
      <PageHeader title="Medicações" subtitle="Prescrição e adesão registrada pelo cuidador." />

      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Conforme prescrito", adherence.asPlanned],
          ["Puladas", adherence.skipped],
          ["Dose diferente", adherence.different],
          ["Avulsas", adherence.adhoc],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-2xl border border-line bg-card shadow-[var(--shadow-card)] p-4">
            <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
            <p className="mt-1 text-2xl font-bold text-text-strong">{value}</p>
            <p className="mt-1 text-[11px] text-muted">nos últimos {PERIOD_DAYS} dias</p>
          </div>
        ))}
      </section>

      <form
        className="mb-6 space-y-3 rounded-2xl border border-line bg-card shadow-[var(--shadow-card)] p-5"
        onSubmit={onSubmit}
      >
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted">Nova prescrição</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Medicamento" value={name} onChange={(e) => setName(e.target.value)} required />
          <Field label="Dose" value={dose} onChange={(e) => setDose(e.target.value)} placeholder="ex.: 1" />
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-text-strong">Unidade</span>
            <SoftSelect
              aria-label="Unidade da dose"
              value={doseUnit}
              onChange={setDoseUnit}
              options={DOSE_UNITS.map((u) => ({ value: u, label: u }))}
            />
          </label>
          <Field
            label="Horários (HH:mm separados por vírgula)"
            value={times}
            onChange={(e) => setTimes(e.target.value)}
            required
          />
        </div>
        <Field label="Observações" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? "Salvando…" : "Prescrever"}
        </Button>
      </form>

      {!(meds.data?.length) ? (
        <EmptyState>Nenhuma medicação prescrita.</EmptyState>
      ) : (
        <div className="mb-8 space-y-3">
          {meds.data.map((m) => (
            <MedicationCard key={m.id} med={m} onDelete={() => setDeleteTarget(m)} />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Remover medicação?"
        description={
          deleteTarget
            ? `“${deleteTarget.name}” será removida do plano do paciente.`
            : undefined
        }
        confirmLabel="Remover"
        cancelLabel="Manter"
        danger
        busy={remove.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) remove.mutate(deleteTarget.id);
        }}
      />

      <section className="mb-8">
        <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wide text-muted">
              Histórico da prescrição
            </h2>
            <p className="text-sm text-muted">
              Mudanças no plano nos últimos {HISTORY_LOOKBACK_DAYS} dias.
            </p>
          </div>
        </div>

        <div className="mb-4 flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <SegmentedControl
            className="w-full sm:w-auto"
            variant="emphasis"
            value={eventFilter}
            onChange={setEventFilter}
            options={[
              { value: "all", label: "Todos" },
              { value: "prescribed", label: "Prescreveu" },
              { value: "altered", label: "Alterou" },
              { value: "removed", label: "Removeu" },
            ]}
          />
          <label className="block min-w-[12rem] flex-1 space-y-1.5 sm:max-w-xs">
            <span className="text-sm font-medium text-text-strong">Medicação</span>
            <SoftSelect
              aria-label="Filtrar por medicação"
              value={medicationFilter}
              onChange={setMedicationFilter}
              options={[
                { value: "all", label: "Todas" },
                ...medicationOptions.map((o) => ({ value: o.id, label: o.label })),
              ]}
            />
          </label>
        </div>

        {historyQuery.isLoading ? (
          <Skeleton className="h-40 w-full rounded-2xl" />
        ) : historyQuery.error ? (
          <QueryErrorState
            message={friendlyError(historyQuery.error)}
            onRetry={() => void historyQuery.refetch()}
          />
        ) : filteredHistory.length === 0 ? (
          <EmptyState>
            {historyEvents.length === 0
              ? "Ainda não há mudanças registradas na prescrição."
              : "Nenhum evento com esses filtros."}
          </EmptyState>
        ) : (
          <ol className="relative space-y-0">
            <span
              className="pointer-events-none absolute bottom-4 top-4 w-px bg-line"
              style={{ left: "0.6875rem" }}
              aria-hidden
            />
            {filteredHistory.map((event) => {
              const kind = classifyPrescriptionEvent(event);
              return (
                <li
                  key={event.id}
                  className="relative grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 pb-5 last:pb-0"
                >
                  <div className="relative flex justify-center pt-2.5">
                    <span
                      className={`relative z-[1] h-3.5 w-3.5 rounded-full border-2 ${
                        kind === "prescribed"
                          ? "border-primary bg-primary"
                          : kind === "removed"
                            ? "border-danger bg-danger"
                            : "border-primary/40 bg-card"
                      }`}
                      aria-hidden
                    />
                  </div>
                  <div className="min-w-0 rounded-[1.25rem] border border-line/80 bg-card px-4 py-3 shadow-[var(--shadow-soft)]">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={historyBadgeVariant(kind)}>
                        {prescriptionEventLabel(kind, event.actorRole)}
                      </Badge>
                      <span className="text-xs tabular-nums text-muted">
                        {formatDateTimePt(event.occurredAt)}
                      </span>
                      {event.actorRole ? (
                        <span className="text-xs text-muted">
                          · {actorRoleLabel(event.actorRole)}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-text-strong">
                      {prescriptionEventDetail(event)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">
        Administrações recentes
      </h2>
      {truncated ? (
        <p className="mb-2 text-xs text-muted">
          Mostrando {adminRows.length} de {String(admins.data?.totalElements)} no período.
        </p>
      ) : null}
      {admins.isLoading ? (
        <Skeleton className="h-32 w-full rounded-2xl" />
      ) : !adminRows.length ? (
        <EmptyState>Nenhuma administração nos últimos {PERIOD_DAYS} dias.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-card shadow-[var(--shadow-card)]">
          <table className="w-full min-w-[28rem] text-left text-sm">
            <thead className="border-b border-line bg-soft text-xs uppercase text-muted">
              <tr>
                <th className="px-4 py-3">Quando</th>
                <th className="px-4 py-3">Medicamento</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {adminRows.slice(0, 40).map((a) => (
                <tr key={a.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 text-muted">{formatDateTimePt(a.administeredAt)}</td>
                  <td className="px-4 py-3 font-medium">
                    {a.medicationName || "—"} {a.medicationDose || a.actualDose || ""}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={adminStatusBadge(a.status)}>{adminStatusLabel(a.status)}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function MedicationCard({ med, onDelete }: { med: Medication; onDelete: () => void }) {
  const doseLabel = formatDoseDisplay(med.dose, med.doseUnit);
  return (
    <div className="rounded-2xl border border-line bg-card shadow-[var(--shadow-card)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-text-strong">
            {med.name}{" "}
            {doseLabel ? (
              <span className="text-sm font-normal text-muted">{doseLabel}</span>
            ) : null}
          </p>
          <p className="text-xs text-muted">
            {med.active ? "Ativa" : "Inativa"} · {scheduleModeLabel(med.scheduleMode)}
            {med.times?.length ? ` · ${med.times.join(", ")}` : ""}
            {" · "}
            {formatCourseLabel(med)}
          </p>
          {med.notes ? <p className="mt-1 text-sm text-text">{med.notes}</p> : null}
        </div>
        <Button type="button" variant="danger" onClick={onDelete}>
          Remover
        </Button>
      </div>
    </div>
  );
}

function summarizeAdherence(admins: Array<{ status: string }>) {
  return {
    asPlanned: admins.filter((a) => a.status === "AS_PLANNED").length,
    skipped: admins.filter((a) => a.status === "SKIPPED").length,
    different: admins.filter((a) => a.status === "DIFFERENT").length,
    adhoc: admins.filter((a) => a.status === "ADHOC").length,
  };
}

function buildMedicationFilterOptions(meds: Medication[], events: AuditEvent[]) {
  const byId = new Map<string, string>();
  for (const med of meds) {
    byId.set(med.id, med.name);
  }
  for (const event of events) {
    if (!event.entityId || byId.has(event.entityId)) continue;
    const name = parseAuditPayload(event.payload).name?.trim();
    if (name) byId.set(event.entityId, name);
  }
  return Array.from(byId.entries())
    .map(([id, label]) => ({ id, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}

function historyBadgeVariant(
  kind: PrescriptionHistoryKind,
): "success" | "crisis" | "pending" | "default" {
  if (kind === "prescribed") return "success";
  if (kind === "removed") return "crisis";
  return "pending";
}

function actorRoleLabel(role: string) {
  switch (role) {
    case "PHYSICIAN":
      return "Médico";
    case "CAREGIVER":
      return "Cuidador";
    case "ADMIN":
      return "Admin";
    default:
      return role;
  }
}
