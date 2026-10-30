"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { useParams } from "next/navigation";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageSkeleton, QueryErrorState, Skeleton } from "@/components/skeleton";
import { useToast } from "@/components/toast";
import { Badge, Button, EmptyState, Field, PageHeader, SoftSelect } from "@/components/ui";
import {
  deleteMedication,
  listAdministrations,
  listMedications,
  saveMedication,
  type Medication,
} from "@/lib/api/clinical";
import { friendlyError } from "@/lib/api/client";
import { MAX_PAGE_SIZE, pageContent } from "@/lib/api/pagination";
import { adminStatusBadge, adminStatusLabel } from "@/lib/display-status";
import { daysAgoKeyFortaleza, formatDateTimePt, todayKeyFortaleza } from "@/lib/fortaleza-date";
import { formatDoseDisplay, scheduleModeLabel } from "@/lib/medication-schedule";
import { useAuthStore } from "@/stores/auth-store";

const DOSE_UNITS = ["ML", "MG", "G", "MCG", "DROP", "CAPSULE", "TABLET", "SACHET", "IU", "PUFF", "OTHER"];
const PERIOD_DAYS = 30;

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

  const from = daysAgoKeyFortaleza(PERIOD_DAYS);
  const to = todayKeyFortaleza();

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
    },
    onError: (err) => toast.error(friendlyError(err)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteMedication(patientId, id),
    onSuccess: async () => {
      setDeleteTarget(null);
      toast.success("Medicamento removido.");
      await queryClient.invalidateQueries({ queryKey: ["medications", patientId] });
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
