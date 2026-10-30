"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { ManageConsultationActions } from "@/components/manage-consultation-actions";
import { SoftDateField } from "@/components/soft-date-field";
import { QueryErrorState, Skeleton } from "@/components/skeleton";
import { ScheduleConsultationModal } from "@/components/schedule-consultation-modal";
import { StartConsultationButton } from "@/components/start-consultation-button";
import {
  Badge,
  Button,
  EmptyState,
  ErrorText,
  PageHeader,
  SegmentedControl,
} from "@/components/ui";
import {
  formatTime,
  parseDateKey,
  plannedEnd,
  plannedStart,
} from "@/lib/consultation-agenda";
import { authErrorMessage } from "@/lib/api/client";
import { MAX_PAGE_SIZE, pageContent } from "@/lib/api/pagination";
import {
  createConsultation,
  listConsultations,
  reopenConsultation,
  startConsultation,
  type Consultation,
  type ConsultationStatus,
} from "@/lib/api/consultations";
import { formatCareSiteAddress } from "@/lib/api/workplace";
import {
  dateKeyFortalezaFromIso,
  daysAgoKeyFortaleza,
  formatDateKeyPt,
  todayKeyFortaleza,
} from "@/lib/fortaleza-date";
import { useAuthStore } from "@/stores/auth-store";
import { useWorkplaceStore } from "@/stores/workplace-store";

type Period = "all" | "30" | "90" | "365" | "custom";

function statusVariant(
  status: ConsultationStatus,
): "pending" | "success" | "muted" | "crisis" | "default" {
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

function consultationMoment(c: Consultation): string | null {
  return c.scheduledAt || c.startedAt || c.createdAt || null;
}

function formatDayHeading(dateKey: string) {
  try {
    const d = parseDateKey(dateKey);
    const label = d.toLocaleDateString("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  } catch {
    return formatDateKeyPt(dateKey);
  }
}

function rowTone(c: Consultation, now: Date): "late" | "missed" | null {
  if (c.status !== "SCHEDULED") return null;
  const end = plannedEnd(c);
  const start = plannedStart(c);
  if (!end || !start) return null;
  if (end.getTime() < now.getTime()) return "missed";
  if (start.getTime() < now.getTime()) return "late";
  return null;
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
  const [period, setPeriod] = useState<Period>("all");
  const [customFrom, setCustomFrom] = useState(() => daysAgoKeyFortaleza(90));
  const [customTo, setCustomTo] = useState(() => todayKeyFortaleza());
  const now = useMemo(() => new Date(), []);

  const fromKey =
    period === "all"
      ? null
      : period === "custom"
        ? customFrom
        : daysAgoKeyFortaleza(Number(period));
  const toKey =
    period === "all"
      ? null
      : period === "custom"
        ? customTo
        : todayKeyFortaleza();

  const query = useQuery({
    queryKey: ["consultations", patientId],
    queryFn: () => listConsultations(patientId, { size: MAX_PAGE_SIZE }),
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

  const reopen = useMutation({
    mutationFn: (id: string) => reopenConsultation(patientId, id),
    onSuccess: async (c) => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["consultations", patientId] });
      await queryClient.invalidateQueries({ queryKey: ["my-consultations"] });
      router.push(`/patients/${patientId}/consultations/${c.id}`);
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  const rows = pageContent(query.data);

  const filtered = useMemo(() => {
    if (!fromKey || !toKey) return rows;
    const from = fromKey <= toKey ? fromKey : toKey;
    const to = fromKey <= toKey ? toKey : fromKey;
    return rows.filter((c) => {
      const iso = consultationMoment(c);
      if (!iso) return false;
      const key = dateKeyFortalezaFromIso(iso);
      return key >= from && key <= to;
    });
  }, [rows, fromKey, toKey]);

  const groups = useMemo(() => {
    const map = new Map<string, Consultation[]>();
    for (const c of filtered) {
      const iso = consultationMoment(c);
      if (!iso) continue;
      const key = dateKeyFortalezaFromIso(iso);
      const list = map.get(key) ?? [];
      list.push(c);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        const ta = consultationMoment(a) ?? "";
        const tb = consultationMoment(b) ?? "";
        return ta.localeCompare(tb);
      });
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  return (
    <div>
      <PageHeader
        title="Consultas"
        display
        subtitle="Histórico e atendimento."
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

      <div className="mb-5 flex min-w-0 flex-col gap-2">
        <SegmentedControl
          className="w-full"
          variant="emphasis"
          value={period}
          onChange={setPeriod}
          options={[
            { value: "all", label: "Tudo" },
            { value: "30", label: "30d" },
            { value: "90", label: "90d" },
            { value: "365", label: "1 ano" },
            { value: "custom", label: "Personalizado" },
          ]}
        />
        {period === "custom" ? (
          <div className="flex flex-wrap items-end gap-3">
            <SoftDateField label="De" value={customFrom} onChange={setCustomFrom} />
            <SoftDateField label="Até" value={customTo} onChange={setCustomTo} />
          </div>
        ) : period === "all" ? (
          <p className="text-sm text-muted">Passado e futuro, sem filtro de data.</p>
        ) : fromKey && toKey ? (
          <p className="text-sm text-muted">
            {formatDateKeyPt(fromKey)} – {formatDateKeyPt(toKey)}
          </p>
        ) : null}
      </div>

      <ErrorText>{error}</ErrorText>
      {query.error ? (
        <QueryErrorState
          message={authErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : query.isLoading ? (
        <div className="space-y-3" role="status" aria-label="Carregando consultas">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState>Nenhuma consulta ainda. Agende ou inicie uma agora.</EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState>Nenhuma consulta neste período.</EmptyState>
      ) : (
        <div className="space-y-8">
          {groups.map(([dayKey, items]) => (
            <section key={dayKey} aria-labelledby={`day-${dayKey}`}>
              <h2
                id={`day-${dayKey}`}
                className="mb-3 font-display text-base font-semibold tracking-tight text-text-strong sm:text-lg"
              >
                {formatDayHeading(dayKey)}
              </h2>
              <ul className="relative">
                <span
                  className="pointer-events-none absolute bottom-6 top-6 w-px bg-line"
                  style={{ left: "calc(3.25rem + 0.625rem)" }}
                  aria-hidden
                />
                <div className="space-y-4">
                  {items.map((c) => (
                    <ConsultationTimelineRow
                      key={c.id}
                      consultation={c}
                      patientId={patientId}
                      now={now}
                      onStart={() => start.mutate(c.id)}
                      starting={start.isPending}
                      onEdit={() => reopen.mutate(c.id)}
                      editing={reopen.isPending && reopen.variables === c.id}
                    />
                  ))}
                </div>
              </ul>
            </section>
          ))}
        </div>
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

function ConsultationTimelineRow({
  consultation: c,
  patientId,
  now,
  onStart,
  starting,
  onEdit,
  editing,
}: {
  consultation: Consultation;
  patientId: string;
  now: Date;
  onStart: () => void;
  starting: boolean;
  onEdit: () => void;
  editing: boolean;
}) {
  const router = useRouter();
  const href = `/patients/${patientId}/consultations/${c.id}`;
  const start = plannedStart(c) ?? (c.startedAt ? new Date(c.startedAt) : null);
  const end =
    plannedEnd(c) ??
    (c.startedAt
      ? new Date(new Date(c.startedAt).getTime() + 60 * 60_000)
      : null);
  const tone = rowTone(c, now);
  const active = c.status === "IN_PROGRESS";
  const done = c.status === "COMPLETED";
  const title = c.title?.trim() || "Consulta médica";

  function openConsultation() {
    router.push(href);
  }

  return (
    <li className="relative grid grid-cols-[3.25rem_1.25rem_minmax(0,1fr)] items-start gap-x-3">
      <button
        type="button"
        onClick={openConsultation}
        className="pt-4 text-right tabular-nums leading-tight transition hover:text-primary"
        aria-label={`Abrir ${title}`}
      >
        <p className="text-sm font-semibold text-text-strong">
          {start ? formatTime(start) : "—"}
        </p>
        <p className="mt-0.5 text-xs text-muted">{end ? formatTime(end) : ""}</p>
      </button>

      <div className="relative flex justify-center pt-[1.35rem]">
        <span
          className={`relative z-[1] h-3.5 w-3.5 rounded-full border-2 ${
            active
              ? "border-primary bg-primary shadow-[0_0_0_4px_rgba(13,85,82,0.12)]"
              : done
                ? "border-line bg-card"
                : "border-primary/40 bg-card"
          }`}
          aria-hidden
        />
      </div>

      <div
        role="link"
        tabIndex={0}
        onClick={openConsultation}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openConsultation();
          }
        }}
        className={`cursor-pointer rounded-[1.25rem] border bg-card p-4 transition duration-200 sm:px-5 sm:py-4 ${
          active
            ? "border-primary shadow-[var(--shadow-card)]"
            : "border-line/80 shadow-[var(--shadow-soft)] hover:border-primary/25"
        }`}
        aria-label={`Abrir ${title}`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-text-strong">{title}</p>
              <Badge variant={statusVariant(c.status)}>{statusLabel(c.status)}</Badge>
              {tone === "late" ? <Badge variant="late">Atrasada</Badge> : null}
              {tone === "missed" ? <Badge variant="crisis">Faltou</Badge> : null}
            </div>
            {c.physicianName ? (
              <p className="mt-0.5 text-sm text-muted">{c.physicianName}</p>
            ) : null}
            {c.careSite ? (
              <p className="mt-0.5 text-xs text-muted">{formatCareSiteAddress(c.careSite)}</p>
            ) : null}
          </div>

          <div
            className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <ManageConsultationActions consultation={c} patientId={patientId} compact iconsOnly />
            {c.status === "SCHEDULED" ? (
              <StartConsultationButton
                scheduledAt={c.scheduledAt}
                onStart={onStart}
                busy={starting}
              />
            ) : null}
            {c.status === "IN_PROGRESS" ? (
              <Button type="button" onClick={openConsultation}>
                Continuar
              </Button>
            ) : null}
            {c.status === "COMPLETED" ? (
              <Button
                type="button"
                variant="secondary"
                onClick={onEdit}
                disabled={editing}
              >
                {editing ? "Reabrindo…" : "Editar"}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </li>
  );
}
