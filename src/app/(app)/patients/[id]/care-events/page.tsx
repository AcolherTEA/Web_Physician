"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";

import { PageSkeleton, QueryErrorState } from "@/components/skeleton";
import { Badge, EmptyState, PageHeader, SegmentedControl } from "@/components/ui";
import {
  listCareEventOccurrences,
  listCareEvents,
  type CareEventOccurrenceStatus,
} from "@/lib/api/care-events";
import { friendlyError } from "@/lib/api/client";
import { daysAgoKeyFortaleza, formatDateTimePt, todayKeyFortaleza } from "@/lib/fortaleza-date";
import { useAuthStore } from "@/stores/auth-store";

const TYPE_LABEL: Record<string, string> = {
  THERAPY: "Terapia",
  PHYSIO: "Fisioterapia",
  OTHER: "Outro",
};

const RECUR_LABEL: Record<string, string> = {
  NONE: "Avulso",
  WEEKDAYS: "Dias da semana",
  EVERY_N_DAYS: "A cada N dias",
};

const STATUS_LABEL: Record<CareEventOccurrenceStatus, string> = {
  PENDING: "Pendente",
  ATTENDED: "Compareceu",
  MISSED: "Faltou",
  RESCHEDULED: "Remarcado",
};

const STATUS_VARIANT: Record<CareEventOccurrenceStatus, "default" | "success" | "crisis" | "pending"> =
  {
    PENDING: "default",
    ATTENDED: "success",
    MISSED: "crisis",
    RESCHEDULED: "pending",
  };

type Tab = "upcoming" | "series";

export default function CareEventsPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);
  const [tab, setTab] = useState<Tab>("upcoming");

  const from = daysAgoKeyFortaleza(7);
  const to = (() => {
    const d = new Date(`${todayKeyFortaleza()}T12:00:00`);
    d.setDate(d.getDate() + 21);
    return d.toISOString().slice(0, 10);
  })();

  const eventsQuery = useQuery({
    queryKey: ["care-events", patientId],
    queryFn: () => listCareEvents(patientId),
    enabled: !!session && !!patientId,
  });

  const occQuery = useQuery({
    queryKey: ["care-event-occurrences", patientId, from, to],
    queryFn: () => listCareEventOccurrences(patientId, from, to),
    enabled: !!session && !!patientId,
  });

  const occurrences = useMemo(() => occQuery.data ?? [], [occQuery.data]);
  const series = useMemo(
    () => (eventsQuery.data ?? []).filter((e) => e.active),
    [eventsQuery.data],
  );

  if (eventsQuery.isLoading || occQuery.isLoading) {
    return <PageSkeleton variant="list" />;
  }

  if (eventsQuery.isError || occQuery.isError) {
    return (
      <QueryErrorState
        message={friendlyError(eventsQuery.error ?? occQuery.error)}
        onRetry={() => {
          void eventsQuery.refetch();
          void occQuery.refetch();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agenda de eventos"
        subtitle="Terapias, fisioterapia e outros compromissos registrados pelo cuidador — presença e observações."
      />

      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { value: "upcoming", label: "Ocorrências" },
          { value: "series", label: "Séries" },
        ]}
      />

      {tab === "upcoming" ? (
        occurrences.length === 0 ? (
          <EmptyState>
            Sem eventos no período. O cuidador ainda não cadastrou terapias ou fisio nesta janela.
          </EmptyState>
        ) : (
          <ul className="space-y-3">
            {occurrences.map((o) => (
              <li
                key={`${o.eventId}-${o.scheduledAt}`}
                className="rounded-[1.25rem] border border-line/80 bg-card p-4 shadow-[var(--shadow-soft)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-text-strong">{o.title}</h3>
                    <p className="mt-1 text-sm text-muted">
                      {TYPE_LABEL[o.eventType] ?? o.eventType} · {formatDateTimePt(o.effectiveAt)}
                    </p>
                  </div>
                  <Badge variant={STATUS_VARIANT[o.status]}>{STATUS_LABEL[o.status]}</Badge>
                </div>
                {o.observation ? (
                  <p className="mt-2 text-sm text-text">{o.observation}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )
      ) : series.length === 0 ? (
        <EmptyState>
          Nenhuma série ativa. Quando o cuidador criar eventos recorrentes, eles aparecem aqui.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {series.map((e) => (
            <li
              key={e.id}
              className="rounded-[1.25rem] border border-line/80 bg-card p-4 shadow-[var(--shadow-soft)]"
            >
              <h3 className="font-semibold text-text-strong">{e.title}</h3>
              <p className="mt-1 text-sm text-muted">
                {TYPE_LABEL[e.eventType] ?? e.eventType} · {RECUR_LABEL[e.recurrence] ?? e.recurrence}
                {e.dueTime ? ` · ${String(e.dueTime).slice(0, 5)}` : ""}
                {e.recurrence === "EVERY_N_DAYS" && e.intervalDays
                  ? ` · a cada ${e.intervalDays} dia(s)`
                  : ""}
                {e.recurrence === "WEEKDAYS" && e.weekdays?.length
                  ? ` · dias ${e.weekdays.join(",")}`
                  : ""}
              </p>
              {e.notes ? <p className="mt-2 text-sm text-text">{e.notes}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
