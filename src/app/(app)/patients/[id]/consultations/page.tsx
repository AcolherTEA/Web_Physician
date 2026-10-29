"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";

import { ManageConsultationActions } from "@/components/manage-consultation-actions";
import { ScheduleConsultationModal } from "@/components/schedule-consultation-modal";
import { Badge, Button, EmptyState, ErrorText, PageHeader, SectionCard } from "@/components/ui";
import { formatTime, plannedEnd, plannedStart } from "@/lib/consultation-agenda";
import { authErrorMessage } from "@/lib/api/client";
import {
  createConsultation,
  listConsultations,
  startConsultation,
  type Consultation,
  type ConsultationStatus,
} from "@/lib/api/consultations";
import { formatCareSiteAddress } from "@/lib/api/workplace";
import { useAuthStore } from "@/stores/auth-store";
import { useWorkplaceStore } from "@/stores/workplace-store";

function statusVariant(status: ConsultationStatus): "pending" | "success" | "muted" | "crisis" | "default" {
  switch (status) {
    case "SCHEDULED":
      return "pending";
    case "IN_PROGRESS":
      return "default";
    case "COMPLETED":
      return "success";
    case "CANCELLED":
      return "muted";
    default:
      return "muted";
  }
}

function statusLabel(status: ConsultationStatus) {
  switch (status) {
    case "SCHEDULED":
      return "Agendada";
    case "IN_PROGRESS":
      return "Em andamento";
    case "COMPLETED":
      return "Concluída";
    case "CANCELLED":
      return "Cancelada";
    default:
      return status;
  }
}

function formatWhen(iso?: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export default function ConsultationsPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const router = useRouter();
  const session = useAuthStore((s) => s.session);
  const careSiteId = useWorkplaceStore((s) => s.careSiteId);
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);

  const query = useQuery({
    queryKey: ["consultations", patientId],
    queryFn: () => listConsultations(patientId),
    enabled: !!session && !!patientId,
  });

  const create = useMutation({
    mutationFn: (body: { startNow?: boolean; title?: string; careSiteId: string }) =>
      createConsultation(patientId, body),
    onSuccess: async (c) => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["consultations", patientId] });
      await queryClient.invalidateQueries({ queryKey: ["my-consultations"] });
      router.push(`/patients/${patientId}/consultations/${c.id}`);
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  const start = useMutation({
    mutationFn: (id: string) => startConsultation(patientId, id),
    onSuccess: async (c) => {
      await queryClient.invalidateQueries({ queryKey: ["consultations", patientId] });
      router.push(`/patients/${patientId}/consultations/${c.id}`);
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  const rows = query.data ?? [];

  return (
    <div>
      <PageHeader
        title="Consultas"
        display
        subtitle="Histórico, agendamento e atendimento no momento."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => setScheduleOpen(true)}>
              Agendar
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!careSiteId) {
                  setError(
                    "Selecione a unidade de atendimento no topo da tela antes de iniciar.",
                  );
                  return;
                }
                create.mutate({
                  startNow: true,
                  title: "Consulta sem agendamento",
                  careSiteId,
                });
              }}
              disabled={create.isPending}
            >
              Iniciar agora
            </Button>
          </div>
        }
      />

      <ErrorText>{error}</ErrorText>
      <ErrorText>{query.error ? authErrorMessage(query.error) : null}</ErrorText>

      <SectionCard
        title="Agenda deste paciente"
        description="Use o calendário para ver dias livres e ocupados antes de marcar."
        className="mb-6"
        actions={
          <Button type="button" onClick={() => setScheduleOpen(true)}>
            Abrir calendário
          </Button>
        }
      >
        <p className="text-sm text-muted">
          Ao agendar, o sistema mostra a densidade da sua agenda (branco → vermelho), o
          cronograma do dia e permite escolher ou digitar início e fim previstos.
        </p>
      </SectionCard>

      {query.isLoading ? (
        <p className="text-sm text-muted">Carregando consultas…</p>
      ) : rows.length === 0 ? (
        <EmptyState>Nenhuma consulta ainda. Agende ou inicie uma agora.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {rows.map((c) => (
            <ConsultationRow
              key={c.id}
              consultation={c}
              patientId={patientId}
              onStart={() => start.mutate(c.id)}
              starting={start.isPending}
            />
          ))}
        </ul>
      )}

      <ScheduleConsultationModal
        open={scheduleOpen}
        mode={scheduleOpen ? { kind: "create", patientId } : null}
        onClose={() => setScheduleOpen(false)}
        onDone={(c) => {
          router.push(`/patients/${patientId}/consultations/${c.id}`);
        }}
      />
    </div>
  );
}

function ConsultationRow({
  consultation: c,
  patientId,
  onStart,
  starting,
}: {
  consultation: Consultation;
  patientId: string;
  onStart: () => void;
  starting: boolean;
}) {
  const start = plannedStart(c);
  const end = plannedEnd(c);

  return (
    <li className="rounded-2xl border border-line bg-card p-4 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-text-strong">
              {c.title?.trim() || "Consulta médica"}
            </p>
            <Badge variant={statusVariant(c.status)}>{statusLabel(c.status)}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted">
            {start && end
              ? `${formatWhen(c.scheduledAt)} · até ${formatTime(end)}`
              : `Agendada: ${formatWhen(c.scheduledAt)}`}
            {c.physicianName ? ` · ${c.physicianName}` : ""}
          </p>
          {c.careSite ? (
            <p className="mt-0.5 text-xs text-muted">{formatCareSiteAddress(c.careSite)}</p>
          ) : null}
          {c.startedAt ? (
            <p className="text-xs text-muted">Início: {formatWhen(c.startedAt)}</p>
          ) : null}
          <div className="mt-3">
            <ManageConsultationActions consultation={c} patientId={patientId} compact />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/patients/${patientId}/consultations/${c.id}`}>
            <Button type="button" variant="secondary">
              Abrir
            </Button>
          </Link>
          {c.status === "SCHEDULED" ? (
            <Button type="button" onClick={onStart} disabled={starting}>
              Iniciar
            </Button>
          ) : null}
          {c.status === "IN_PROGRESS" ? (
            <Link href={`/patients/${patientId}/consultations/${c.id}`}>
              <Button type="button">Continuar</Button>
            </Link>
          ) : null}
        </div>
      </div>
    </li>
  );
}
