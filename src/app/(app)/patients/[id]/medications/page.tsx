"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { useParams } from "next/navigation";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button, EmptyState, ErrorText, Field, PageHeader } from "@/components/ui";
import {
  deleteMedication,
  listAdministrations,
  listMedications,
  saveMedication,
  type Medication,
} from "@/lib/api/clinical";
import { authErrorMessage } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";

const DOSE_UNITS = ["ML", "MG", "G", "MCG", "DROP", "CAPSULE", "TABLET", "SACHET", "IU", "PUFF", "OTHER"];

export default function MedicationsPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [dose, setDose] = useState("");
  const [doseUnit, setDoseUnit] = useState("MG");
  const [notes, setNotes] = useState("");
  const [times, setTimes] = useState("08:00,20:00");
  const [deleteTarget, setDeleteTarget] = useState<Medication | null>(null);

  const meds = useQuery({
    queryKey: ["medications", patientId],
    queryFn: () => listMedications(patientId),
    enabled: !!session && !!patientId,
  });
  const admins = useQuery({
    queryKey: ["administrations", patientId],
    queryFn: () => listAdministrations(patientId),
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
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["medications", patientId] });
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteMedication(patientId, id),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["medications", patientId] });
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  const adherence = summarizeAdherence(admins.data ?? []);

  return (
    <div>
      <PageHeader title="Medicações" subtitle="Prescrição e adesão registrada pelo cuidador." />
      <ErrorText>{error}</ErrorText>
      <ErrorText>{meds.error ? authErrorMessage(meds.error) : null}</ErrorText>

      <section className="mb-6 grid gap-3 sm:grid-cols-4">
        {[
          ["Conforme prescrito", adherence.asPlanned],
          ["Puladas", adherence.skipped],
          ["Diferentes", adherence.different],
          ["Avulsas", adherence.adhoc],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-2xl border border-line bg-card shadow-[var(--shadow-card)] p-4">
            <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
            <p className="mt-1 text-2xl font-bold text-text-strong">{value}</p>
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
            <select
              className="w-full rounded-xl border border-input-border bg-input-bg px-3 py-2.5 text-sm"
              value={doseUnit}
              onChange={(e) => setDoseUnit(e.target.value)}
            >
              {DOSE_UNITS.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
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

      {meds.isLoading ? (
        <p className="text-sm text-muted">Carregando…</p>
      ) : !(meds.data?.length) ? (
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
      {admins.isLoading ? (
        <p className="text-sm text-muted">Carregando adesão…</p>
      ) : !(admins.data?.length) ? (
        <EmptyState>Nenhuma administração registrada.</EmptyState>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-[var(--shadow-card)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-soft text-xs uppercase text-muted">
              <tr>
                <th className="px-4 py-3">Quando</th>
                <th className="px-4 py-3">Medicamento</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {admins.data.slice(0, 40).map((a) => (
                <tr key={a.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 text-muted">{a.administeredAt}</td>
                  <td className="px-4 py-3 font-medium">
                    {a.medicationName || "—"} {a.medicationDose || a.actualDose || ""}
                  </td>
                  <td className="px-4 py-3">{a.status}</td>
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
  return (
    <div className="rounded-2xl border border-line bg-card shadow-[var(--shadow-card)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-text-strong">
            {med.name}{" "}
            <span className="text-sm font-normal text-muted">
              {med.dose} {med.doseUnit}
            </span>
          </p>
          <p className="text-xs text-muted">
            {med.active ? "Ativa" : "Inativa"} · {med.scheduleMode}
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
