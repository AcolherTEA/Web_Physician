"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Pie3D } from "@/components/analytics/Pie3D";
import { Skeleton } from "@/components/skeleton";
import { Badge, EmptyState, SectionCard, SoftSelect } from "@/components/ui";
import { getOutcomeContinuity, type Continuity } from "@/lib/api/clinical";
import { ApiError, friendlyError } from "@/lib/api/client";
import type { PatientAnalytics } from "@/lib/api/patients";
import type { DistributionSlice } from "@/lib/distribution";

const FILLED = "#9747FF";
const NOT_FILLED = "#C9C7FF";

type OutcomeOption = { code: string; name: string };

type DayRow = {
  periodStart: string;
  periodEnd: string;
  filled: boolean;
  status: string;
  late: boolean;
  cycleId?: string | null;
};

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

function fillLabel(status: string, late: boolean) {
  const base =
    status === "COMPLETE"
      ? "Completo"
      : status === "PARTIAL"
        ? "Parcial"
        : status === "PENDING"
          ? "Não preenchido"
          : status || "Não preenchido";
  return late ? `${base} · atrasado` : base;
}

function fillVariant(status: string, late: boolean): "success" | "pending" | "crisis" | "muted" {
  if (late) return "crisis";
  if (status === "COMPLETE") return "success";
  if (status === "PARTIAL") return "pending";
  return "muted";
}

function isFilled(status: string) {
  return status === "COMPLETE" || status === "PARTIAL";
}

function outcomesFromAnalytics(data: PatientAnalytics): OutcomeOption[] {
  const map = new Map<string, string>();
  for (const f of data.frequency) {
    if (!map.has(f.outcomeCode)) map.set(f.outcomeCode, f.outcomeName);
  }
  for (const field of data.fields) {
    if (!map.has(field.outcomeCode)) map.set(field.outcomeCode, field.outcomeName);
  }
  return Array.from(map.entries())
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

function slotsToDays(continuity?: Continuity | null): DayRow[] {
  return [...(continuity?.slots ?? [])]
    .sort((a, b) => b.periodStart.localeCompare(a.periodStart))
    .map((s) => ({
      periodStart: s.periodStart,
      periodEnd: s.periodEnd,
      filled: isFilled(s.fillStatus),
      status: s.fillStatus,
      late: s.late,
      cycleId: s.cycleId,
    }));
}

function fillSlices(days: DayRow[]): DistributionSlice[] {
  const filled = days.filter((d) => d.filled).length;
  const missing = days.length - filled;
  return [
    { key: "filled", label: "Preenchidos", value: filled, color: FILLED },
    { key: "missing", label: "Não preenchidos", value: missing, color: NOT_FILLED },
  ];
}

export function OutcomeFillSelectCard({
  patientId,
  data,
  from,
  to,
  className,
}: {
  patientId: string;
  data: PatientAnalytics;
  from: string;
  to: string;
  className?: string;
}) {
  const options = useMemo(() => outcomesFromAnalytics(data), [data]);
  const [outcomeCode, setOutcomeCode] = useState(options[0]?.code ?? "");
  const [datesOpen, setDatesOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "filled" | "missing">("all");

  useEffect(() => {
    if (!options.length) {
      setOutcomeCode("");
      return;
    }
    if (!options.some((o) => o.code === outcomeCode)) {
      setOutcomeCode(options[0].code);
    }
  }, [options, outcomeCode]);

  useEffect(() => {
    setDatesOpen(false);
    setFilter("all");
  }, [outcomeCode, from, to]);

  const continuityQuery = useQuery({
    queryKey: ["continuity-fill-card", patientId, outcomeCode, from, to],
    queryFn: () => getOutcomeContinuity(patientId, outcomeCode, from, to),
    enabled: !!patientId && !!outcomeCode,
  });

  const days = useMemo(() => slotsToDays(continuityQuery.data), [continuityQuery.data]);
  const slices = useMemo(() => fillSlices(days), [days]);
  const filledCount = days.filter((d) => d.filled).length;
  const selectedName =
    options.find((o) => o.code === outcomeCode)?.name ?? continuityQuery.data?.outcomeName ?? outcomeCode;

  const visibleDays = useMemo(() => {
    if (filter === "filled") return days.filter((d) => d.filled);
    if (filter === "missing") return days.filter((d) => !d.filled);
    return days;
  }, [days, filter]);

  function openDates(nextFilter: "all" | "filled" | "missing" = "all") {
    setFilter(nextFilter);
    setDatesOpen(true);
  }

  return (
    <SectionCard
      title="Preenchimento por desfecho"
      description="Escolha o desfecho: preenchidos × não preenchidos no período."
      className={className}
      actions={
        options.length ? (
          <SoftSelect
            size="sm"
            className="w-full min-w-[10rem] sm:w-56"
            aria-label="Desfecho"
            value={outcomeCode}
            onChange={setOutcomeCode}
            options={options.map((o) => ({ value: o.code, label: o.name }))}
            placeholder="Desfecho"
          />
        ) : undefined
      }
    >
      {!options.length ? (
        <EmptyState>Sem desfechos no período selecionado.</EmptyState>
      ) : (
        <>
          {continuityQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="mx-auto h-40 w-40 rounded-full" />
              <Skeleton className="h-3 w-full rounded-full" />
              <Skeleton className="h-3 w-2/3 rounded-full" />
            </div>
          ) : continuityQuery.error instanceof ApiError &&
            (continuityQuery.error.data.code === "OUTCOME_NOT_MONITORED" ||
              continuityQuery.error.status === 404) ? (
            <EmptyState>
              {selectedName} não está em acompanhamento agora. Ative o desfecho em Cuidado →
              Desfechos acompanhados para ver preenchimento esperado.
            </EmptyState>
          ) : continuityQuery.error ? (
            <EmptyState>{friendlyError(continuityQuery.error)}</EmptyState>
          ) : days.length === 0 ? (
            <EmptyState>Sem slots esperados para {selectedName} neste intervalo.</EmptyState>
          ) : (
            <>
              <p className="mb-2 text-sm text-muted">
                {selectedName}: {plural(filledCount, "preenchido", "preenchidos")} de{" "}
                {days.length}
              </p>
              <Pie3D
                slices={slices}
                ariaLabel={`${selectedName}: preenchidos e não preenchidos`}
                showLabels={false}
                layout="side"
                onSliceSelect={(key) => {
                  if (key === "filled") openDates("filled");
                  else if (key === "missing") openDates("missing");
                  else openDates("all");
                }}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openDates("filled")}
                  className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <Badge variant="success">{plural(filledCount, "preenchido", "preenchidos")}</Badge>
                </button>
                <button
                  type="button"
                  onClick={() => openDates("missing")}
                  className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <Badge variant="muted">
                    {plural(days.length - filledCount, "não preenchido", "não preenchidos")}
                  </Badge>
                </button>
                <button
                  type="button"
                  onClick={() => setDatesOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-sm font-medium text-primary"
                  aria-expanded={datesOpen}
                  aria-controls="outcome-fill-dates"
                >
                  {datesOpen ? "Ocultar datas" : "Ver quando"}
                  <ChevronDown
                    size={16}
                    className={`transition ${datesOpen ? "rotate-180" : ""}`}
                    aria-hidden
                  />
                </button>
              </div>
            </>
          )}

          {datesOpen && days.length > 0 ? (
            <div id="outcome-fill-dates" className="mt-4 border-t border-line/70 pt-4">
              <div className="mb-3 flex flex-wrap gap-2">
                {(
                  [
                    ["all", "Todos"],
                    ["filled", "Preenchidos"],
                    ["missing", "Não preenchidos"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      filter === key
                        ? "bg-primary text-on-primary"
                        : "bg-soft text-muted hover:text-text-strong"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {visibleDays.length === 0 ? (
                <EmptyState>Nenhuma data neste filtro.</EmptyState>
              ) : (
                <ol className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {visibleDays.map((day) => (
                    <li
                      key={`${day.periodStart}-${day.cycleId ?? "slot"}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-line/70 bg-soft/40 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-text-strong">{day.periodStart}</p>
                        {day.periodEnd !== day.periodStart ? (
                          <p className="text-xs text-muted">até {day.periodEnd}</p>
                        ) : null}
                      </div>
                      <Badge variant={fillVariant(day.status, day.late)}>
                        {fillLabel(day.status, day.late)}
                      </Badge>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ) : null}
        </>
      )}
    </SectionCard>
  );
}
