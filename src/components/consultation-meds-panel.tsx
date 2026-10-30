"use client";

import { useState } from "react";

import { PrescriptionForm } from "@/components/prescription-form";
import { Button, EmptyState } from "@/components/ui";
import type { Medication, SaveMedicationBody } from "@/lib/api/clinical";
import {
  draftFromMedication,
  formatCourseLabel,
  formatDoseDisplay,
  scheduleModeLabel,
} from "@/lib/medication-schedule";

type Props = {
  patientId: string;
  consultationId: string;
  activeMeds: Medication[];
  editable: boolean;
  pending?: boolean;
  onSave: (body: SaveMedicationBody, medicationId?: string) => Promise<void>;
  onSuspend: (medicationId: string) => Promise<void>;
};

export function ConsultationMedsPanel({
  activeMeds,
  editable,
  pending,
  onSave,
  onSuspend,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = activeMeds.find((m) => m.id === editingId) ?? null;

  return (
    <div className="space-y-3">
      {activeMeds.length === 0 ? (
        <EmptyState>Nenhuma medicação ativa. Prescreva abaixo.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {activeMeds.map((m) => {
            const doseLabel = formatDoseDisplay(m.dose, m.doseUnit);
            return (
              <li
                key={m.id}
                className="rounded-xl border border-line bg-soft/50 px-3 py-2.5 text-sm"
              >
                {editingId === m.id && editing ? (
                  <PrescriptionForm
                    pending={pending}
                    medicationId={m.id}
                    initialDraft={draftFromMedication(m)}
                    submitLabel="Salvar medicação"
                    onCancel={() => setEditingId(null)}
                    onSubmit={async (bodies, id) => {
                      await onSave(bodies[0], id);
                      setEditingId(null);
                    }}
                  />
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-text-strong">
                        {m.name}
                        {doseLabel ? (
                          <span className="font-normal text-muted"> · {doseLabel}</span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {scheduleModeLabel(m.scheduleMode)}
                        {m.times?.length
                          ? ` · ${m.times.map((t) => t.slice(0, 5)).join(", ")}`
                          : ""}
                        {m.intervalHours ? ` · a cada ${m.intervalHours}h` : ""}
                        {" · "}
                        {formatCourseLabel(m)}
                      </p>
                    </div>
                    {editable ? (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          className="!px-3 !py-1.5"
                          onClick={() => setEditingId(m.id)}
                        >
                          Alterar
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          className="!px-3 !py-1.5"
                          disabled={pending}
                          onClick={() => void onSuspend(m.id)}
                        >
                          Suspender
                        </Button>
                      </div>
                    ) : null}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
