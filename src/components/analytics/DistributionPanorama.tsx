"use client";

import { useMemo } from "react";

import { Pie3D } from "@/components/analytics/Pie3D";
import { Badge, EmptyState, SectionCard } from "@/components/ui";
import type { OutcomeCatalogItem } from "@/lib/api/clinical";
import type { PatientAnalytics } from "@/lib/api/patients";
import {
  adherenceSlices,
  buildOutcomeDistributions,
  diaryFillSummary,
  recordsByOutcomeSlices,
  type FieldDistribution,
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

export function DistributionPanorama({
  data,
  catalog,
}: {
  data: PatientAnalytics;
  catalog?: OutcomeCatalogItem[];
}) {
  const outcomes = useMemo(() => buildOutcomeDistributions(data, catalog), [data, catalog]);
  const fill = useMemo(() => diaryFillSummary(data.frequency), [data.frequency]);
  const adherence = useMemo(() => adherenceSlices(data.medications), [data.medications]);
  const byOutcome = useMemo(() => recordsByOutcomeSlices(data.frequency), [data.frequency]);
  const doses = adherence.reduce((s, x) => s + x.value, 0);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1.4fr]">
        <SectionCard
          title="Preenchimento do diário"
          description={`${plural(fill.total, "ciclo", "ciclos")} no período`}
        >
          <Pie3D slices={fill.slices} ariaLabel="Ciclos do diário completos e parciais" />
          {fill.total > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge variant={fill.latePct >= 20 ? "late" : "muted"}>
                {plural(fill.late, "atrasado", "atrasados")} ({fill.latePct}%)
              </Badge>
            </div>
          ) : null}
        </SectionCard>

        <SectionCard
          title="Adesão à medicação"
          description={`${plural(doses, "administração registrada", "administrações registradas")}`}
        >
          <Pie3D slices={adherence} ariaLabel="Administrações por status" />
        </SectionCard>

        <SectionCard
          title="Registros por desfecho"
          description="O que a família mais acompanhou."
          className="md:col-span-2 xl:col-span-1"
        >
          <Pie3D
            slices={byOutcome}
            ariaLabel="Ciclos do diário por desfecho"
            showLabels={false}
            layout="side"
          />
        </SectionCard>
      </div>

      {outcomes.length === 0 ? (
        <EmptyState>Sem respostas do diário no período selecionado.</EmptyState>
      ) : (
        outcomes.map((outcome) => (
          <section
            key={outcome.outcomeCode}
            className="rounded-[1.25rem] border border-line/80 bg-card p-4 shadow-[var(--shadow-card)] sm:p-6"
          >
            <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="flex items-center gap-2.5 text-lg font-semibold text-text-strong">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: outcome.accent }}
                  aria-hidden
                />
                {outcome.outcomeName}
              </h2>
              <p className="text-sm text-muted">
                {plural(outcome.records, "registro", "registros")} no período
              </p>
            </header>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {outcome.fields.map((field) => (
                <FieldCard key={field.fieldCode} field={field} outcomeName={outcome.outcomeName} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
