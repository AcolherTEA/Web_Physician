"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Clock3, X } from "lucide-react";
import { useState } from "react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { ScheduleConsultationModal } from "@/components/schedule-consultation-modal";
import { Button, ErrorText } from "@/components/ui";
import {
  DEFAULT_DURATION_MINUTES,
  plannedEnd,
  formatTime,
  plannedStart,
} from "@/lib/consultation-agenda";
import { authErrorMessage } from "@/lib/api/client";
import {
  cancelConsultation,
  updateConsultation,
  type Consultation,
} from "@/lib/api/consultations";

type Props = {
  consultation: Consultation;
  patientId: string;
  compact?: boolean;
  iconsOnly?: boolean;
};

function shiftTimes(c: Consultation, deltaMinutes: number) {
  const start = plannedStart(c);
  if (!start) return null;
  const end =
    plannedEnd(c) ??
    new Date(start.getTime() + DEFAULT_DURATION_MINUTES * 60_000);
  return {
    scheduledAt: new Date(start.getTime() + deltaMinutes * 60_000).toISOString(),
    scheduledEndAt: new Date(end.getTime() + deltaMinutes * 60_000).toISOString(),
  };
}

export function ManageConsultationActions({
  consultation: c,
  patientId,
  compact = false,
  iconsOnly = false,
}: Props) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);

  const canManage = c.status === "SCHEDULED" || c.status === "IN_PROGRESS";
  const canReschedule = c.status === "SCHEDULED";

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["my-consultations"] });
    await queryClient.invalidateQueries({ queryKey: ["consultations", patientId] });
    await queryClient.invalidateQueries({
      queryKey: ["consultation", patientId, c.id],
    });
  };

  const reschedule = useMutation({
    mutationFn: (body: { scheduledAt: string; scheduledEndAt: string }) =>
      updateConsultation(patientId, c.id, body),
    onSuccess: async () => {
      setError(null);
      await invalidate();
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  const cancel = useMutation({
    mutationFn: () => cancelConsultation(patientId, c.id),
    onSuccess: async () => {
      setCancelOpen(false);
      setError(null);
      await invalidate();
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  if (!canManage) return null;

  function onShift(delta: number) {
    const body = shiftTimes(c, delta);
    if (!body) {
      setError("Consulta sem horário agendado.");
      return;
    }
    reschedule.mutate(body);
  }

  const busy = reschedule.isPending || cancel.isPending;

  const dialogs = (
    <>
      <ConfirmDialog
        open={cancelOpen}
        title="Cancelar consulta?"
        description={cancelDescription(c)}
        confirmLabel="Cancelar consulta"
        cancelLabel="Manter"
        danger
        busy={cancel.isPending}
        onCancel={() => setCancelOpen(false)}
        onConfirm={() => cancel.mutate()}
      />

      <ScheduleConsultationModal
        open={rescheduleOpen}
        mode={
          rescheduleOpen
            ? { kind: "reschedule", patientId, consultation: c }
            : null
        }
        onClose={() => setRescheduleOpen(false)}
      />
    </>
  );

  if (iconsOnly) {
    return (
      <div className="flex items-center gap-1">
        {error ? (
          <span className="sr-only" role="alert">
            {error}
          </span>
        ) : null}
        {canReschedule ? (
          <button
            type="button"
            className="rounded-full p-2 text-muted transition duration-200 hover:bg-soft hover:text-text-strong disabled:opacity-50"
            disabled={busy}
            onClick={() => setRescheduleOpen(true)}
            title="Reagendar"
            aria-label="Reagendar"
          >
            <Clock3 size={16} strokeWidth={1.75} />
          </button>
        ) : null}
        <button
          type="button"
          className="rounded-full p-2 text-muted transition duration-200 hover:bg-danger-soft hover:text-danger disabled:opacity-50"
          disabled={busy}
          onClick={() => setCancelOpen(true)}
          title="Cancelar"
          aria-label="Cancelar consulta"
        >
          <X size={16} strokeWidth={1.75} />
        </button>
        {dialogs}
      </div>
    );
  }

  return (
    <div className={compact ? "space-y-1" : "space-y-2"}>
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap gap-2">
        {canReschedule ? (
          <>
            <Button
              type="button"
              variant="secondary"
              className={compact ? "px-2.5 py-1.5 text-xs" : undefined}
              disabled={busy || !c.scheduledAt}
              onClick={() => onShift(-30)}
              title="Adiantar 30 minutos"
            >
              Adiantar 30 min
            </Button>
            <Button
              type="button"
              variant="secondary"
              className={compact ? "px-2.5 py-1.5 text-xs" : undefined}
              disabled={busy || !c.scheduledAt}
              onClick={() => onShift(30)}
              title="Adiar 30 minutos"
            >
              Adiar 30 min
            </Button>
            <Button
              type="button"
              variant="secondary"
              className={compact ? "px-2.5 py-1.5 text-xs" : undefined}
              disabled={busy}
              onClick={() => setRescheduleOpen(true)}
            >
              Reagendar
            </Button>
          </>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          className={compact ? "px-2.5 py-1.5 text-xs" : undefined}
          disabled={busy}
          onClick={() => setCancelOpen(true)}
        >
          Cancelar
        </Button>
      </div>
      {dialogs}
    </div>
  );
}

function cancelDescription(c: Consultation) {
  const start = plannedStart(c);
  const who = c.patientName?.trim() || "este paciente";
  const when = start ? ` de ${start.toLocaleDateString("pt-BR")} às ${formatTime(start)}` : "";
  return `A consulta${when} com ${who} será cancelada. O cuidador será avisado.`;
}
