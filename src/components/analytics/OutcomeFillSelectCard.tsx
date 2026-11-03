"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";

import { Pie3D } from "@/components/analytics/Pie3D";
import { Skeleton } from "@/components/skeleton";
import { Badge, EmptyState, SectionCard, SoftSelect } from "@/components/ui";
import {
  getOutcomeContinuity,
  listOutcomeMonitors,
  type Continuity,
} from "@/lib/api/clinical";
import { ApiError, friendlyError } from "@/lib/api/client";
import type { PatientAnalytics } from "@/lib/api/patients";
import { diaryFillBadge, diaryFillLabelWithLate } from "@/lib/display-status";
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

function OutcomeFillInteractive({
  days,
  selectedName,
  slices,
}: {
  days: DayRow[];
  selectedName: string;
  slices: DistributionSlice[];
}) {
  const [datesOpen, setDatesOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "filled" | "missing">("all");
  const filledCount = days.filter((d) => d.filled).length;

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
    <>
      <p className="mb-2 text-sm text-muted">
        {selectedName}: {plural(filledCount, "preenchido", "preenchidos")} de {days.length}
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
                  <Badge variant={diaryFillBadge(day.status, day.late)}>
                    {diaryFillLabelWithLate(day.status, day.late)}
                  </Badge>
                </li>
              ))}
            </ol>
          )}
        </div>
      ) : null}
    </>
  );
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
  const catalogOptions = useMemo(() => outcomesFromAnalytics(data), [data]);

  const monitorsQuery = useQuery({
    queryKey: ["outcome-monitors", patientId],
    queryFn: () => listOutcomeMonitors(patientId),
    enabled: !!patientId,
  });

  const monitoredCodes = useMemo(() => {
    const set = new Set<string>();
    for (const m of monitorsQuery.data ?? []) {
      if (m.active) set.add(m.outcomeCode);
    }
    return set;
  }, [monitorsQuery.data]);

  const selectOptions = useMemo(() => {
    const monitored = catalogOptions
      .filter((o) => monitoredCodes.has(o.code))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      .map((o) => ({ value: o.code, label: o.name, group: "Acompanhados" }));
    const others = catalogOptions
      .filter((o) => !monitoredCodes.has(o.code))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      .map((o) => ({ value: o.code, label: o.name, group: "Demais" }));
    return [...monitored, ...others];
  }, [catalogOptions, monitoredCodes]);

  const defaultCode = useMemo(() => {
    const firstMonitored = selectOptions.find((o) => o.group === "Acompanhados");
    return firstMonitored?.value ?? selectOptions[0]?.value ?? "";
  }, [selectOptions]);

  const [pickedCode, setPickedCode] = useState<string | null>(null);
  const outcomeCode =
    pickedCode && selectOptions.some((o) => o.value === pickedCode)
      ? pickedCode
      : defaultCode;
  const setOutcomeCode = (code: string) => setPickedCode(code);

  const continuityQuery = useQuery({
    queryKey: ["continuity-fill-card", patientId, outcomeCode, from, to],
    queryFn: () => getOutcomeContinuity(patientId, outcomeCode, from, to),
    enabled: !!patientId && !!outcomeCode,
  });

  const days = useMemo(() => slotsToDays(continuityQuery.data), [continuityQuery.data]);
  const slices = useMemo(() => fillSlices(days), [days]);
  const selectedName =
    selectOptions.find((o) => o.value === outcomeCode)?.label ??
    continuityQuery.data?.outcomeName ??
    outcomeCode;

  return (
    <SectionCard
      title="Preenchimento por desfecho"
      description="Escolha o desfecho: preenchidos × não preenchidos no período."
      className={className}
      actions={
        selectOptions.length ? (
          <SoftSelect
            size="sm"
            className="w-full min-w-[10rem] sm:w-56"
            aria-label="Desfecho"
            value={outcomeCode}
            onChange={setOutcomeCode}
            options={selectOptions}
            placeholder="Desfecho"
          />
        ) : undefined
      }
    >
      {!selectOptions.length ? (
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
            <div
              role="alert"
              className="rounded-2xl border border-danger/25 bg-danger-soft/55 px-4 py-3 text-center text-sm font-medium text-danger"
            >
              <p>{friendlyError(continuityQuery.error)}</p>
              <button
                type="button"
                className="mt-2 text-sm font-semibold text-primary underline-offset-2 hover:underline"
                onClick={() => void continuityQuery.refetch()}
              >
                Tentar de novo
              </button>
            </div>
          ) : days.length === 0 ? (
            <EmptyState>Sem slots esperados para {selectedName} neste intervalo.</EmptyState>
          ) : (
            <OutcomeFillInteractive
              key={`${outcomeCode}-${from}-${to}`}
              days={days}
              selectedName={selectedName}
              slices={slices}
            />
          )}
        </>
      )}
    </SectionCard>
  );
}
