"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  NotebookPen,
  Pill,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, type ReactNode } from "react";

import { Skeleton } from "@/components/skeleton";
import { Badge } from "@/components/ui";
import { fieldSeriesLabel, isoDayLabel, scoreTrend } from "@/lib/analytics-insights";
import {
  getAttentionInbox,
  listClinicalNotes,
  listMedications,
} from "@/lib/api/clinical";
import { listConsultations, type Consultation } from "@/lib/api/consultations";
import { MAX_PAGE_SIZE, pageContent } from "@/lib/api/pagination";
import { getPatientAnalytics, type PatientDetail } from "@/lib/api/patients";
import { attentionReasons } from "@/lib/attention-reasons";
import { SUPPORT_LEVEL_LABEL } from "@/lib/clinical-labels";
import { higherIsBetter } from "@/lib/distribution";
import { daysAgoKeyFortaleza, todayKeyFortaleza } from "@/lib/fortaleza-date";
import { formatDoseDisplay } from "@/lib/medication-schedule";
import { useAuthStore } from "@/stores/auth-store";

const DAYS = 30;

function daysAgoIso(days: number) {
  return days === 0 ? todayKeyFortaleza() : daysAgoKeyFortaleza(days);
}

function pct(part: number, total: number) {
  return total > 0 ? `${Math.round((part / total) * 100)}%` : "—";
}

function dateTime(iso: string) {
  const d = new Date(iso);
  return `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
}

function SummaryCard({
  href,
  icon: Icon,
  title,
  cta,
  children,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  cta: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group flex min-w-0 flex-col rounded-[1.25rem] border border-line/80 bg-card p-5 shadow-[var(--shadow-card)] transition duration-200 hover:border-primary/30 hover:shadow-[var(--shadow-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
    >
      <div className="mb-3 flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <Icon size={16} aria-hidden />
        </span>
        <h3 className="text-sm font-semibold text-text-strong">{title}</h3>
      </div>
      <div className="flex-1 text-sm">{children}</div>
      <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
        {cta}
        <ArrowRight
          size={14}
          className="transition duration-150 group-hover:translate-x-0.5"
          aria-hidden
        />
      </span>
    </Link>
  );
}

function Muted({ children }: { children: ReactNode }) {
  return <p className="text-muted">{children}</p>;
}

function Loading() {
  return (
    <div className="space-y-2.5" aria-hidden>
      <Skeleton className="h-3.5 w-4/5 rounded-full" />
      <Skeleton className="h-3.5 w-3/5 rounded-full" />
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <dt className="text-muted">{label}</dt>
      <dd className="font-semibold tabular-nums text-text-strong">{value}</dd>
    </div>
  );
}

function lastAndNext(consultations: Consultation[]) {
  const now = Date.now();
  const at = (c: Consultation) =>
    new Date(c.endedAt ?? c.startedAt ?? c.scheduledAt ?? c.createdAt).getTime();
  const next = consultations
    .filter((c) => c.status === "SCHEDULED" && c.scheduledAt && new Date(c.scheduledAt).getTime() >= now)
    .sort((a, b) => at(a) - at(b))[0];
  const last = consultations
    .filter((c) => c.status === "COMPLETED")
    .sort((a, b) => at(b) - at(a))[0];
  return { next, last };
}

/**
 * Resumo clínico no topo da Visão geral: o essencial da criança em cards clicáveis,
 * cada um levando à página completa do assunto. Usa as mesmas queries (e o mesmo cache)
 * das telas de Medicações, Análises, Consultas e Notas.
 */
export function PatientSummary({ patient }: { patient: PatientDetail }) {
  const session = useAuthStore((s) => s.session);
  const patientId = patient.id;
  const base = `/patients/${patientId}`;
  const from = daysAgoIso(DAYS);
  const to = daysAgoIso(0);
  const enabled = !!session && !!patientId;

  const attentionQuery = useQuery({
    queryKey: ["attention-inbox"],
    queryFn: getAttentionInbox,
    enabled,
  });
  const medsQuery = useQuery({
    queryKey: ["medications", patientId],
    queryFn: () => listMedications(patientId),
    enabled,
  });
  const analyticsQuery = useQuery({
    queryKey: ["patient-analytics", patientId, from, to],
    queryFn: () => getPatientAnalytics(patientId, { from, to }),
    enabled,
  });
  const consultationsQuery = useQuery({
    queryKey: ["consultations", patientId],
    queryFn: () => listConsultations(patientId, { size: MAX_PAGE_SIZE }),
    enabled,
  });
  const notesQuery = useQuery({
    queryKey: ["clinical-notes", patientId],
    queryFn: () => listClinicalNotes(patientId),
    enabled,
  });

  const attention = attentionQuery.data?.find((i) => i.patientId === patientId);
  const reasons = attention ? attentionReasons(attention) : [];
  const activeMeds = (medsQuery.data ?? []).filter((m) => m.active);

  const period = useMemo(() => {
    const data = analyticsQuery.data;
    if (!data) return null;
    let complete = 0;
    let partial = 0;
    let crises = 0;
    for (const f of data.frequency) {
      complete += f.complete;
      partial += f.partial;
      if (f.outcomeCode === "CRISIS") crises += f.complete + f.partial;
    }
    const meds = data.medications.reduce(
      (acc, m) => {
        acc.ok += m.asPlanned;
        acc.all += m.asPlanned + m.skipped + m.different;
        return acc;
      },
      { ok: 0, all: 0 },
    );
    // Até 2 tendências relevantes (pioras primeiro), só com respostas suficientes.
    const trends = data.fields
      .filter((f) => f.fieldType === "LIKERT")
      .map((f) =>
        scoreTrend(
          fieldSeriesLabel(f),
          data.series
            .filter((p) => p.fieldCode === f.fieldCode && p.valueNumber != null)
            .map((p) => ({ at: p.at, value: p.valueNumber as number })),
          higherIsBetter(f.fieldCode),
        ),
      )
      .filter((t): t is NonNullable<typeof t> => !!t && t.tone !== "flat")
      .sort((a, b) => (a.tone === "down" ? 0 : 1) - (b.tone === "down" ? 0 : 1))
      .slice(0, 2);
    return { cycles: complete + partial, complete, crises, meds, trends, fill: data.diaryFill };
  }, [analyticsQuery.data]);

  const { next, last } = lastAndNext(pageContent(consultationsQuery.data));
  const lastNote = [...(notesQuery.data ?? [])].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  )[0];

  const profile = patient.clinicalProfile;
  const facts = [
    patient.ageYears != null ? `${patient.ageYears} ${patient.ageYears === 1 ? "ano" : "anos"}` : null,
    profile ? SUPPORT_LEVEL_LABEL[profile.autismSupportLevel] : null,
    profile?.diagnosisConfirmed
      ? `Diagnóstico${profile.diagnosisDate ? ` em ${profile.diagnosisDate.slice(0, 4)}` : " confirmado"}`
      : profile
        ? "Diagnóstico não confirmado"
        : null,
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-4">
      {facts.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {facts.map((fact) => (
            <span
              key={fact}
              className="rounded-full border border-line/80 bg-card px-3 py-1 text-xs font-semibold text-text-strong"
            >
              {fact}
            </span>
          ))}
        </div>
      ) : null}

      {reasons.length > 0 && attention ? (
        <Link
          href={`${base}${reasons[0].path}`}
          className="group flex flex-wrap items-center gap-2.5 rounded-[1.25rem] border border-danger/20 bg-danger-soft/60 px-5 py-3.5 transition duration-150 hover:border-danger/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/30"
        >
          <span className="text-sm font-semibold text-danger">Precisa de atenção</span>
          {reasons.map((reason) => {
            const Icon = reason.icon;
            return (
              <Badge key={reason.rank} variant={reason.variant} className="gap-1">
                <Icon size={12} aria-hidden />
                {reason.label(attention)}
              </Badge>
            );
          })}
          <ArrowRight
            size={16}
            className="ml-auto text-danger transition duration-150 group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <SummaryCard href={`${base}/medications`} icon={Pill} title="Medicações em uso" cta="Ver medicações">
          {medsQuery.isLoading ? (
            <Loading />
          ) : activeMeds.length === 0 ? (
            <Muted>Nenhuma medicação ativa.</Muted>
          ) : (
            <ul className="space-y-1.5">
              {activeMeds.slice(0, 4).map((m) => {
                const doseLabel = formatDoseDisplay(m.dose, m.doseUnit);
                return (
                  <li key={m.id} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate font-medium text-text-strong">
                      {m.name}
                      {doseLabel ? (
                        <span className="font-normal text-muted"> · {doseLabel}</span>
                      ) : null}
                    </span>
                    {m.times?.length ? (
                      <span className="shrink-0 text-xs tabular-nums text-muted">
                        {m.times.map((t) => t.slice(0, 5)).join(" · ")}
                      </span>
                    ) : null}
                  </li>
                );
              })}
              {activeMeds.length > 4 ? (
                <li className="text-xs text-muted">+{activeMeds.length - 4} outras</li>
              ) : null}
            </ul>
          )}
        </SummaryCard>

        <SummaryCard href={`${base}/analysis`} icon={Activity} title={`Últimos ${DAYS} dias`} cta="Ver análises">
          {analyticsQuery.isLoading ? (
            <Loading />
          ) : !period || (period.cycles === 0 && !period.fill?.expected) ? (
            <Muted>Sem registros do diário no período.</Muted>
          ) : (
            <dl>
              <Metric
                label="Diário preenchido"
                value={
                  period.fill?.expected
                    ? `${pct(period.fill.filled, period.fill.expected)} · ${period.fill.filled} de ${period.fill.expected}`
                    : "—"
                }
              />
              <Metric label="Registros completos" value={pct(period.complete, period.cycles)} />
              <Metric label="Adesão à medicação" value={pct(period.meds.ok, period.meds.all)} />
              <Metric label="Crises no diário" value={String(period.crises)} />
              {period.trends.map((t) => (
                <p
                  key={t.text}
                  className={`mt-1.5 text-xs font-semibold ${t.tone === "down" ? "text-danger" : "text-success"}`}
                >
                  {t.text}
                </p>
              ))}
            </dl>
          )}
        </SummaryCard>

        <SummaryCard href={`${base}/consultations`} icon={CalendarDays} title="Consultas" cta="Ver consultas">
          {consultationsQuery.isLoading ? (
            <Loading />
          ) : !next && !last ? (
            <Muted>Nenhuma consulta ainda.</Muted>
          ) : (
            <dl>
              <Metric
                label="Próxima"
                value={next?.scheduledAt ? dateTime(next.scheduledAt) : "Não agendada"}
              />
              <Metric
                label="Última"
                value={
                  last
                    ? isoDayLabel((last.endedAt ?? last.startedAt ?? last.scheduledAt ?? last.createdAt).slice(0, 10))
                    : "—"
                }
              />
            </dl>
          )}
        </SummaryCard>

        <SummaryCard href={`${base}/notes`} icon={NotebookPen} title="Última nota do médico" cta="Ver notas">
          {notesQuery.isLoading ? (
            <Loading />
          ) : !lastNote ? (
            <Muted>Nenhuma nota ainda.</Muted>
          ) : (
            <div>
              <p className="line-clamp-3 text-text">{lastNote.body}</p>
              <p className="mt-1.5 text-xs text-muted">
                {isoDayLabel(lastNote.createdAt.slice(0, 10))}
                {lastNote.authorName ? ` · ${lastNote.authorName}` : ""}
              </p>
            </div>
          )}
        </SummaryCard>
      </div>
    </div>
  );
}
