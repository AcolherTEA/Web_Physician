"use client";

import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";

import { OutcomeFillSelectCard } from "@/components/analytics/OutcomeFillSelectCard";
import { Pie3D } from "@/components/analytics/Pie3D";
import { Badge, EmptyState, SectionCard } from "@/components/ui";
import { fillRate } from "@/lib/analytics-insights";
import type { OutcomeCatalogItem } from "@/lib/api/clinical";
import type { PatientAnalytics } from "@/lib/api/patients";
import {
  adherenceSlices,
  buildOutcomeDistributions,
  diaryFillSummary,
  type FieldDistribution,
  type OutcomeDistribution,
} from "@/lib/distribution";

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

function FieldCard({ field, outcomeName }: { field: FieldDistribution; outcomeName: string }) {
  return (
    <article className="flex flex-col rounded-[1.25rem] border border-line/80 bg-soft/30 p-4">
      <header className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold leading-snug text-text-strong">{field.label}</h3>
          <p className="mt-0.5 text-xs text-muted">{plural(field.total, "resposta", "respostas")}</p>
        </div>
        <Badge variant="muted" className="shrink-0">
          {field.summary}
        </Badge>
      </header>
      <Pie3D slices={field.slices} ariaLabel={`${outcomeName} · ${field.label}: distribuição das respostas`} />
    </article>
  );
}

function OutcomeAccordionRow({
  outcome,
  expanded,
  onToggle,
}: {
  outcome: OutcomeDistribution;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <section className="rounded-[1.25rem] border border-line/80 bg-card shadow-[var(--shadow-card)]">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-3 rounded-[1.25rem] px-3 py-3 text-left transition hover:bg-soft/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:px-4"
        aria-expanded={expanded}
        aria-controls={`panorama-outcome-${outcome.outcomeCode}`}
      >
        <ChevronDown
          size={18}
          className={`shrink-0 text-muted transition ${expanded ? "" : "-rotate-90"}`}
          aria-hidden
        />
        <span
          className="h-3 w-3 shrink-0 rounded-full"
          style={{ backgroundColor: outcome.accent }}
          aria-hidden
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold text-text-strong sm:text-lg">
            {outcome.outcomeName}
          </span>
          <span className="block text-sm text-muted">
            {plural(outcome.records, "registro", "registros")} no período
            {outcome.fields.length
              ? ` · ${plural(outcome.fields.length, "campo", "campos")}`
              : ""}
          </span>
        </span>
      </button>

      {expanded ? (
        <div
          id={`panorama-outcome-${outcome.outcomeCode}`}
          className="border-t border-line/70 px-4 pb-4 pt-3 sm:px-6 sm:pb-6"
        >
          {outcome.fields.length === 0 ? (
            <EmptyState>Sem campos Sim/Não ou Likert neste desfecho.</EmptyState>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {outcome.fields.map((field) => (
                <FieldCard key={field.fieldCode} field={field} outcomeName={outcome.outcomeName} />
              ))}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}

export function DistributionPanorama({
  patientId,
  data,
  catalog,
  from,
  to,
}: {
  patientId: string;
  data: PatientAnalytics;
  catalog?: OutcomeCatalogItem[];
  from: string;
  to: string;
}) {
  const outcomes = useMemo(() => buildOutcomeDistributions(data, catalog), [data, catalog]);
  const fill = useMemo(() => diaryFillSummary(data.frequency), [data.frequency]);
  const filledRate = fillRate(data.diaryFill);
  const adherence = useMemo(() => adherenceSlices(data.medications), [data.medications]);
  const doses = adherence.reduce((s, x) => s + x.value, 0);
  const [expandedCodes, setExpandedCodes] = useState<Set<string>>(() => new Set());

  function toggle(code: string) {
    setExpandedCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1.4fr]">
        <SectionCard
          title="Preenchimento do diário"
          description={`${plural(fill.total, "ciclo", "ciclos")} no período`}
        >
          <Pie3D slices={fill.slices} ariaLabel="Ciclos do diário completos e parciais" />
          {fill.total > 0 || filledRate != null ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {filledRate != null ? (
                <Badge variant={filledRate < 80 ? "late" : "muted"}>
                  {data.diaryFill.filled} de {data.diaryFill.expected} esperados ({filledRate}%)
                </Badge>
              ) : null}
              {fill.total > 0 ? (
                <Badge variant={fill.latePct >= 20 ? "late" : "muted"}>
                  {plural(fill.late, "atrasado", "atrasados")} ({fill.latePct}%)
                </Badge>
              ) : null}
            </div>
          ) : null}
        </SectionCard>

        <SectionCard
          title="Adesão à medicação"
          description={`${plural(doses, "administração registrada", "administrações registradas")}`}
        >
          <Pie3D slices={adherence} ariaLabel="Administrações por status" />
        </SectionCard>

        <OutcomeFillSelectCard
          patientId={patientId}
          data={data}
          from={from}
          to={to}
          className="md:col-span-2 xl:col-span-1"
        />
      </div>

      {outcomes.length === 0 ? (
        <EmptyState>Sem respostas do diário no período selecionado.</EmptyState>
      ) : (
        <div className="space-y-3">
          {outcomes.map((outcome) => (
            <OutcomeAccordionRow
              key={outcome.outcomeCode}
              outcome={outcome}
              expanded={expandedCodes.has(outcome.outcomeCode)}
              onToggle={() => toggle(outcome.outcomeCode)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
