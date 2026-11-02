"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { ChartPanel } from "@/components/analytics/ChartPanel";
import { DistributionPanorama } from "@/components/analytics/DistributionPanorama";
import { SoftDateField } from "@/components/soft-date-field";
import { PageSkeleton, QueryErrorState, Skeleton, SkeletonCard } from "@/components/skeleton";
import {
  Button,
  ChartBox,
  ChartLegend,
  ChipSelect,
  EmptyState,
  MetricCard,
  SectionCard,
  SegmentedControl,
  chartFillStyle,
} from "@/components/ui";
import { friendlyError } from "@/lib/api/client";
import { MAX_PAGE_SIZE, pageContent } from "@/lib/api/pagination";
import {
  beforeAfterMean,
  fieldSeriesLabel,
  rateInsight,
  trendInsight,
} from "@/lib/analytics-insights";
import { buildClinicalNarratives } from "@/lib/clinical-narratives";
import {
  getInsights,
  listAdministrations,
  listMedications,
  listOutcomeCatalog,
} from "@/lib/api/clinical";
import {
  getMedicationTimeline,
  getPatientAnalytics,
  type AnalyticsFieldMeta,
} from "@/lib/api/patients";
import {
  daysAgoKeyFortaleza,
  formatDateKeyPt,
  todayKeyFortaleza,
} from "@/lib/fortaleza-date";
import { useAuthStore } from "@/stores/auth-store";

type Period = "7" | "30" | "90" | "custom";
type Tab = "panorama" | "overview" | "insights" | "compare";

function initialTab(raw: string | null): Tab {
  if (raw === "overview" || raw === "insights" || raw === "compare") return raw;
  return "panorama";
}

/** Cores bem distintas (evitar dois teals seguidos — legenda ilegível). */
const CHART_COLORS = ["#0B4F56", "#B53A3D", "#C9852A", "#2F6FED", "#6B7C80"];
const GRID = "#e3e7ee";
const AXIS_TICK = { fontSize: 10, fill: "#6B7C80" } as const;

/** Dias civis inclusivos yyyy-mm-dd (UTC calendar step — sem drift de fuso). */
function eachDateKey(fromKey: string, toKey: string): string[] {
  const parse = (key: string) => {
    const m = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    return {
      y: Number(m[1]),
      mo: Number(m[2]),
      d: Number(m[3]),
    };
  };
  const a = parse(fromKey);
  const b = parse(toKey);
  if (!a || !b) return [];
  const out: string[] = [];
  let t = Date.UTC(a.y, a.mo - 1, a.d);
  const end = Date.UTC(b.y, b.mo - 1, b.d);
  while (t <= end && out.length < 400) {
    const dt = new Date(t);
    out.push(
      `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`,
    );
    t += 24 * 60 * 60 * 1000;
  }
  return out;
}

function formatChartTick(value: string) {
  return formatDateKeyPt(String(value));
}

const EVENT_FREQ_OPTIONS = [
  {
    id: "CRISIS",
    label: "Crise",
    dataKey: "freq_CRISIS",
    color: "#B53A3D",
  },
  {
    id: "INTERCURRENCE",
    label: "Intercorrência",
    dataKey: "freq_INTERCURRENCE",
    color: "#C9852A",
  },
] as const;

type EventFreqCode = (typeof EVENT_FREQ_OPTIONS)[number]["id"];

function daysAgoIso(days: number) {
  return daysAgoKeyFortaleza(days);
}

function todayIso() {
  return todayKeyFortaleza();
}

function kindLabel(kind: string) {
  if (kind === "PRESCRIBED") return "Prescrita";
  if (kind === "UPDATED") return "Alterada";
  if (kind === "DEACTIVATED") return "Desativada";
  return kind;
}

function AnalysisPageContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);
  const [tab, setTab] = useState<Tab>(() =>
    initialTab(searchParams.get("view")),
  );
  const [period, setPeriod] = useState<Period>("30");
  const [customFrom, setCustomFrom] = useState(daysAgoIso(30));
  const [customTo, setCustomTo] = useState(todayIso());
  const [selectedFields, setSelectedFields] = useState<string[] | null>(null);
  const [selectedMeds, setSelectedMeds] = useState<string[] | null>(null);
  const [compareFields, setCompareFields] = useState<string[] | null>(null);
  const [compareMeds, setCompareMeds] = useState<string[] | null>(null);
  const [compareEvents, setCompareEvents] = useState<string[] | null>(null);
  const [showTimeline, setShowTimeline] = useState(true);

  const from = period === "custom" ? customFrom : daysAgoIso(Number(period));
  const to = period === "custom" ? customTo : todayIso();

  const query = useQuery({
    queryKey: ["patient-analytics", patientId, from, to],
    queryFn: () => getPatientAnalytics(patientId, { from, to }),
    enabled: !!session && !!patientId,
  });

  const insightsQuery = useQuery({
    queryKey: ["insights", patientId, from, to],
    queryFn: () => getInsights(patientId, from, to),
    enabled: !!session && !!patientId && (tab === "insights" || tab === "overview" || tab === "compare"),
  });

  const medsQuery = useQuery({
    queryKey: ["medications", patientId],
    queryFn: () => listMedications(patientId),
    enabled: !!session && !!patientId && tab === "compare",
  });

  const adminsQuery = useQuery({
    queryKey: ["administrations", patientId, from, to],
    queryFn: () =>
      listAdministrations(patientId, from, to, { size: MAX_PAGE_SIZE }),
    enabled: !!session && !!patientId && tab === "overview",
  });

  const timelineQuery = useQuery({
    queryKey: ["med-timeline", patientId, from, to],
    queryFn: () => getMedicationTimeline(patientId, from, to),
    enabled: !!session && !!patientId && tab === "compare",
  });

  const catalogQuery = useQuery({
    queryKey: ["outcome-catalog"],
    queryFn: () => listOutcomeCatalog(),
    enabled: !!session && tab === "panorama",
    staleTime: 5 * 60_000,
  });

  const data = query.data;
  const insights = insightsQuery.data;

  const fieldOptions = useMemo(() => {
    const fields = data?.fields ?? [];
    return fields.filter(
      (f) =>
        f.fieldType === "LIKERT" ||
        f.fieldType === "NUMBER" ||
        f.fieldType === "SCALE",
    );
  }, [data?.fields]);

  const activeFieldCodes =
    selectedFields ?? fieldOptions.slice(0, 3).map((f) => f.fieldCode);
  const activeMedIds =
    selectedMeds ??
    (data?.medications ?? []).slice(0, 3).map((m) => m.medicationId);

  const compareFieldCodes =
    compareFields ?? fieldOptions.slice(0, 2).map((f) => f.fieldCode);
  const compareMedIds =
    compareMeds ??
    (data?.medications ?? []).slice(0, 2).map((m) => m.medicationId);

  const availableEventCodes = useMemo(() => {
    const present = new Set<EventFreqCode>();
    for (const f of data?.frequency ?? []) {
      if (f.outcomeCode !== "CRISIS" && f.outcomeCode !== "INTERCURRENCE") {
        continue;
      }
      if (f.complete + f.partial <= 0) continue;
      present.add(f.outcomeCode);
    }
    return EVENT_FREQ_OPTIONS.map((o) => o.id).filter((id) => present.has(id));
  }, [data?.frequency]);

  const compareEventCodes = compareEvents ?? availableEventCodes;

  const lineFields: AnalyticsFieldMeta[] = fieldOptions.filter((f) =>
    activeFieldCodes.includes(f.fieldCode),
  );

  const chartSeries = useMemo(() => {
    if (!data) return [];
    const byDate = new Map<string, Record<string, number | string | null>>();
    for (const point of data.series) {
      if (!activeFieldCodes.includes(point.fieldCode)) continue;
      if (point.valueNumber == null) continue;
      const row = byDate.get(point.at) ?? { date: point.at };
      row[point.fieldCode] = point.valueNumber;
      byDate.set(point.at, row);
    }
    // Calendário denso no período: eixo X proporcional + nulls explícitos por série
    // (Recharts sem connectNulls quebrava a linha quando outra série tinha ponto no dia).
    const keys = eachDateKey(from, to);
    if (!keys.length) {
      return Array.from(byDate.values()).sort((a, b) =>
        String(a.date).localeCompare(String(b.date)),
      );
    }
    return keys.map((date) => {
      const row: Record<string, number | string | null> = {
        ...(byDate.get(date) ?? { date }),
        date,
      };
      for (const code of activeFieldCodes) {
        if (row[code] == null) row[code] = null;
      }
      return row;
    });
  }, [data, activeFieldCodes, from, to]);

  const diaryInsights = useMemo(() => {
    return lineFields
      .map((f) => {
        const pts = (data?.series ?? [])
          .filter((p) => p.fieldCode === f.fieldCode && p.valueNumber != null)
          .map((p) => ({ at: p.at, value: p.valueNumber as number }));
        return trendInsight(fieldSeriesLabel(f), pts);
      })
      .filter(Boolean) as Array<{ text: string; tone: "up" | "down" | "flat" }>;
  }, [data, lineFields]);

  const freqChart = useMemo(() => {
    if (!data) return [];
    const byDate = new Map<
      string,
      { date: string; completo: number; parcial: number; atrasado: number }
    >();
    for (const f of data.frequency) {
      const row = byDate.get(f.date) ?? {
        date: f.date,
        completo: 0,
        parcial: 0,
        atrasado: 0,
      };
      row.completo += f.complete;
      row.parcial += f.partial;
      row.atrasado += f.late;
      byDate.set(f.date, row);
    }
    return Array.from(byDate.values()).sort((a, b) =>
      a.date.localeCompare(b.date),
    );
  }, [data]);

  const freqInsights = useMemo(() => {
    const total = freqChart.reduce(
      (acc, d) => {
        acc.c += d.completo;
        acc.p += d.parcial;
        acc.l += d.atrasado;
        return acc;
      },
      { c: 0, p: 0, l: 0 },
    );
    const den = total.c + total.p + total.l;
    return [
      rateInsight("Completos", total.c, den),
      rateInsight("Atrasados", total.l, den),
    ].filter(Boolean) as Array<{ text: string; tone: "flat" }>;
  }, [freqChart]);

  const medChart = useMemo(() => {
    if (!data) return [];
    const meds = data.medications.filter((m) =>
      activeMedIds.includes(m.medicationId),
    );
    const byDate = new Map<
      string,
      {
        date: string;
        conforme: number;
        pulada: number;
        diferente: number;
        avulsa: number;
      }
    >();
    for (const med of meds) {
      for (const day of med.byDay) {
        const row = byDate.get(day.date) ?? {
          date: day.date,
          conforme: 0,
          pulada: 0,
          diferente: 0,
          avulsa: 0,
        };
        row.conforme += day.asPlanned;
        row.pulada += day.skipped;
        row.diferente += day.different;
        row.avulsa += day.adhoc;
        byDate.set(day.date, row);
      }
    }
    return Array.from(byDate.values()).sort((a, b) =>
      a.date.localeCompare(b.date),
    );
  }, [data, activeMedIds]);

  const medInsights = useMemo(() => {
    const meds = (data?.medications ?? []).filter((m) =>
      activeMedIds.includes(m.medicationId),
    );
    const totals = meds.reduce(
      (acc, m) => {
        acc.ok += m.asPlanned;
        acc.skip += m.skipped;
        acc.all += m.asPlanned + m.skipped + m.different + m.adhoc;
        return acc;
      },
      { ok: 0, skip: 0, all: 0 },
    );
    return [
      rateInsight("Conforme prescrito", totals.ok, totals.all),
      rateInsight("Puladas", totals.skip, totals.all),
    ].filter(Boolean) as Array<{ text: string; tone: "flat" }>;
  }, [data, activeMedIds]);

  const compareOverlay = useMemo(() => {
    if (!data) return [];
    const byDate = new Map<string, Record<string, number | string>>();
    for (const point of data.series) {
      if (
        !compareFieldCodes.includes(point.fieldCode) ||
        point.valueNumber == null
      )
        continue;
      const row = byDate.get(point.at) ?? { date: point.at };
      row[point.fieldCode] = point.valueNumber;
      byDate.set(point.at, row);
    }
    for (const med of data.medications.filter((m) =>
      compareMedIds.includes(m.medicationId),
    )) {
      for (const day of med.byDay) {
        const row = byDate.get(day.date) ?? { date: day.date };
        const key = `med_${med.medicationId}`;
        row[key] = day.asPlanned;
        row[`${key}_skip`] = day.skipped;
        byDate.set(day.date, row);
      }
    }
    return Array.from(byDate.values()).sort((a, b) =>
      String(a.date).localeCompare(String(b.date)),
    );
  }, [data, compareFieldCodes, compareMedIds]);

  const eventFreqChart = useMemo(() => {
    if (!data || !compareEventCodes.length) return [];
    const byDate = new Map<string, Record<string, number | string>>();
    for (const f of data.frequency) {
      if (!compareEventCodes.includes(f.outcomeCode)) continue;
      const key = `freq_${f.outcomeCode}`;
      const row = byDate.get(f.date) ?? { date: f.date };
      row[key] = (Number(row[key] ?? 0) || 0) + f.complete + f.partial;
      byDate.set(f.date, row);
    }
    for (const row of byDate.values()) {
      for (const code of compareEventCodes) {
        const key = `freq_${code}`;
        if (row[key] == null) row[key] = 0;
      }
    }
    return Array.from(byDate.values()).sort((a, b) =>
      String(a.date).localeCompare(String(b.date)),
    );
  }, [data, compareEventCodes]);

  const eventFreqSummaries = useMemo(() => {
    return EVENT_FREQ_OPTIONS.filter((meta) =>
      compareEventCodes.includes(meta.id),
    ).map((meta) => {
      const total = (data?.frequency ?? [])
        .filter((f) => f.outcomeCode === meta.id)
        .reduce((sum, f) => sum + f.complete + f.partial, 0);
      return {
        key: `freq-${meta.id}`,
        text: `${meta.label}: ${total} no período`,
      };
    });
  }, [compareEventCodes, data?.frequency]);

  const compareSummaries = useMemo(() => {
    const meds = medsQuery.data ?? [];
    const results: Array<{
      key: string;
      text: string;
      tone: "up" | "down" | "flat";
    }> = [];
    for (const fieldCode of compareFieldCodes) {
      const meta = fieldOptions.find((f) => f.fieldCode === fieldCode);
      if (!meta) continue;
      const pts = (data?.series ?? [])
        .filter((p) => p.fieldCode === fieldCode && p.valueNumber != null)
        .map((p) => ({ at: p.at, value: p.valueNumber as number }));
      for (const medId of compareMedIds) {
        const med = meds.find((m) => m.id === medId);
        const cut = med?.createdAt?.slice(0, 10);
        if (!med || !cut || cut < from || cut > to) continue;
        const ba = beforeAfterMean(pts, cut);
        if (!ba) continue;
        const tone =
          ba.deltaPct > 2 ? "up" : ba.deltaPct < -2 ? "down" : "flat";
        results.push({
          key: `${fieldCode}-${medId}`,
          text: `Após ${med.name}: ${fieldSeriesLabel(meta)} ${ba.before} → ${ba.after} (${ba.deltaPct > 0 ? "+" : ""}${ba.deltaPct}%)`,
          tone,
        });
      }
    }
    return results;
  }, [
    compareFieldCodes,
    compareMedIds,
    data,
    fieldOptions,
    from,
    medsQuery.data,
    to,
  ]);

  const timelineEvents = timelineQuery.data?.events ?? [];
  const compareFieldMetas = fieldOptions.filter((f) =>
    compareFieldCodes.includes(f.fieldCode),
  );
  const compareMedMetas = (data?.medications ?? []).filter((m) =>
    compareMedIds.includes(m.medicationId),
  );
  const compareEventMetas = EVENT_FREQ_OPTIONS.filter((o) =>
    compareEventCodes.includes(o.id),
  );

  const adminRows = useMemo(() => {
    return pageContent(adminsQuery.data)
      .filter((a) => !a.medicationId || activeMedIds.includes(a.medicationId))
      .slice(0, 40);
  }, [adminsQuery.data, activeMedIds]);

  const diaryHistoryRows = useMemo(() => {
    return (data?.series ?? [])
      .filter(
        (p) => activeFieldCodes.includes(p.fieldCode) && p.valueNumber != null,
      )
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 50);
  }, [data, activeFieldCodes]);

  const periodBar = (
    <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <SegmentedControl
        className="w-full sm:w-auto"
        variant="emphasis"
        value={period}
        onChange={setPeriod}
        options={[
          { value: "7", label: "7d" },
          { value: "30", label: "30d" },
          { value: "90", label: "90d" },
          { value: "custom", label: "Personalizado" },
        ]}
      />
      {period === "custom" ? (
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <div className="min-w-0 sm:w-44">
            <SoftDateField label="De" value={customFrom} onChange={setCustomFrom} />
          </div>
          <div className="min-w-0 sm:w-44">
            <SoftDateField label="Até" value={customTo} onChange={setCustomTo} />
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">
          {from} → {to}
        </p>
      )}
    </div>
  );

  const insightOutcomeChart =
    insights?.byOutcome.map((o) => ({
      name:
        o.outcomeName.length > 18
          ? `${o.outcomeName.slice(0, 16)}…`
          : o.outcomeName,
      completo: o.completeCount,
      parcial: o.partialCount,
      atrasado: o.lateCount,
    })) ?? [];

  const insightMedChart = insights
    ? [
        { name: "Conforme prescrito", value: insights.medicationAdherence.asPlanned },
        { name: "Pulada", value: insights.medicationAdherence.skipped },
        { name: "Dose diferente", value: insights.medicationAdherence.different },
        { name: "Avulsa", value: insights.medicationAdherence.adhoc },
      ]
    : [];

  const clinicalNarratives = useMemo(
    () =>
      buildClinicalNarratives({
        insights: insightsQuery.data,
        analytics: data,
      }),
    [insightsQuery.data, data],
  );

  const narrativeStrip =
    clinicalNarratives.length > 0 ? (
      <div className="grid gap-2 sm:grid-cols-2">
        {clinicalNarratives.slice(0, tab === "insights" ? 8 : 4).map((n) => (
          <div
            key={n.id}
            className="rounded-2xl border border-line bg-soft/80 px-3 py-2.5 text-sm"
          >
            <p className="font-semibold text-text-strong">{n.title}</p>
            <p className="mt-0.5 text-muted">{n.body}</p>
          </div>
        ))}
      </div>
    ) : null;

  return (
    <div className="min-w-0 space-y-5 overflow-x-hidden">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-semibold text-text-strong">
            Análises
          </h2>
          <p className="mt-1 text-sm text-muted">
            Panorama, séries, indicadores resumidos e comparação — tudo nesta ficha.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tab === "insights" ? (
            <Button
              type="button"
              variant="accent"
              onClick={() => window.print()}
            >
              Imprimir / PDF
            </Button>
          ) : null}
          <Link href={`/patients/${patientId}/outcomes`}>
            <Button type="button" variant="secondary">
              Desfechos
            </Button>
          </Link>
        </div>
      </div>

      <SegmentedControl
        variant="emphasis"
        value={tab}
        onChange={setTab}
        options={[
          { value: "panorama", label: "Panorama" },
          { value: "overview", label: "Geral" },
          { value: "insights", label: "Insights" },
          { value: "compare", label: "Comparar" },
        ]}
      />

      <SectionCard>{periodBar}</SectionCard>

      <div key={tab} className="panel-fade-in space-y-5">
        {tab === "insights" ? (
          <>
            {insightsQuery.error ? (
              <QueryErrorState
                message={friendlyError(insightsQuery.error)}
                onRetry={() => void insightsQuery.refetch()}
              />
            ) : null}
            {insightsQuery.isLoading ? (
              <p className="text-sm text-muted">Calculando indicadores…</p>
            ) : !insights ? (
              <EmptyState>Sem dados de insights.</EmptyState>
            ) : (
              <div className="space-y-5 print:space-y-4">
                {narrativeStrip ? (
                  <SectionCard
                    title="Leitura clínica do período"
                    description="Síntese automática a partir do diário, crises e adesão."
                  >
                    {narrativeStrip}
                  </SectionCard>
                ) : null}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                  <MetricCard
                    label="Conclusão do diário"
                    value={`${Math.round(insights.diary.completionRate * 100)}%`}
                  />
                  <MetricCard
                    label="Completos"
                    value={insights.diary.complete}
                  />
                  <MetricCard
                    label="Crises no diário"
                    value={insights.crisisDiaryCount}
                    tone={insights.crisisDiaryCount > 0 ? "danger" : "default"}
                  />
                  <MetricCard
                    label="Alertas à rede"
                    value={insights.crisisAlertCount}
                    tone={insights.crisisAlertCount > 0 ? "danger" : "default"}
                  />
                  <MetricCard
                    label="Intercorrências"
                    value={insights.intercurrenceCount}
                    tone={insights.intercurrenceCount > 0 ? "danger" : "default"}
                  />
                </div>

                <SectionCard title="Frequência por desfecho">
                  {insightOutcomeChart.length === 0 ? (
                    <EmptyState>Sem ciclos no período.</EmptyState>
                  ) : (
                    <ChartBox heightClass="h-64 sm:h-72">
                      <BarChart
                        responsive
                        data={insightOutcomeChart}
                        margin={{ top: 8, right: 8, left: -8, bottom: 8 }}
                        style={chartFillStyle}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                        <XAxis
                          dataKey="name"
                          tick={AXIS_TICK}
                          interval={0}
                          angle={-20}
                          textAnchor="end"
                          height={56}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={AXIS_TICK}
                          width={36}
                        />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="completo" fill="#0B4F56" radius={4} />
                        <Bar dataKey="parcial" fill="#6B7C80" radius={4} />
                        <Bar dataKey="atrasado" fill="#B53A3D" radius={4} />
                      </BarChart>
                    </ChartBox>
                  )}
                </SectionCard>

                <SectionCard
                  title="Adesão à medicação"
                  description={`Prescrições ativas: ${insights.medicationAdherence.activePrescriptions}`}
                >
                  <ChartBox heightClass="h-56 sm:h-64">
                    <BarChart
                      responsive
                      data={insightMedChart}
                      margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                      style={chartFillStyle}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                      <XAxis dataKey="name" tick={AXIS_TICK} />
                      <YAxis
                        allowDecimals={false}
                        tick={AXIS_TICK}
                        width={36}
                      />
                      <Tooltip />
                      <Bar
                        dataKey="value"
                        fill="#1A9B86"
                        radius={4}
                        name="Registros"
                      />
                    </BarChart>
                  </ChartBox>
                </SectionCard>
              </div>
            )}
          </>
        ) : (
          <>
            {query.error ? (
              <QueryErrorState
                message={friendlyError(query.error)}
                onRetry={() => void query.refetch()}
              />
            ) : null}
            {query.isLoading ? (
              <div className="space-y-4" role="status" aria-label="Carregando séries">
                <Skeleton className="h-8 w-48" />
                <div className="grid gap-3 lg:grid-cols-2">
                  <SkeletonCard className="min-h-56" />
                  <SkeletonCard className="min-h-56" />
                </div>
              </div>
            ) : !data ? (
              <EmptyState>Sem dados de análise.</EmptyState>
            ) : tab === "panorama" ? (
              <DistributionPanorama
                patientId={patientId}
                data={data}
                catalog={catalogQuery.data}
                from={from}
                to={to}
              />
            ) : tab === "overview" ? (
              <>
                {narrativeStrip}
                <ChartPanel
                  title="Campos do diário"
                  description="Séries numéricas do diário no período."
                  insights={diaryInsights}
                  toolbar={
                    fieldOptions.length ? (
                      <ChipSelect
                        title="Campos do diário"
                        colors={CHART_COLORS}
                        options={fieldOptions.map((f) => ({
                          id: f.fieldCode,
                          label: fieldSeriesLabel(f),
                        }))}
                        values={activeFieldCodes}
                        onChange={(next) => setSelectedFields(next)}
                      />
                    ) : undefined
                  }
                  detailFilters={
                    fieldOptions.length ? (
                      <ChipSelect
                        title="Campos do diário"
                        colors={CHART_COLORS}
                        options={fieldOptions.map((f) => ({
                          id: f.fieldCode,
                          label: fieldSeriesLabel(f),
                        }))}
                        values={activeFieldCodes}
                        onChange={(next) => setSelectedFields(next)}
                      />
                    ) : null
                  }
                  detailLegend={
                    <ChartLegend
                      items={lineFields.map((f, i) => ({
                        id: f.fieldCode,
                        label: fieldSeriesLabel(f),
                        color: CHART_COLORS[i % CHART_COLORS.length],
                      }))}
                    />
                  }
                  detailHistory={
                    <div>
                      <h4 className="mb-2 text-sm font-semibold text-text-strong">
                        Histórico (amostra)
                      </h4>
                      {diaryHistoryRows.length === 0 ? (
                        <EmptyState>Sem pontos.</EmptyState>
                      ) : (
                        <div className="overflow-x-auto rounded-2xl border border-line">
                          <table className="w-full text-left text-sm">
                            <thead className="bg-soft text-xs uppercase text-muted">
                              <tr>
                                <th className="px-3 py-2">Data</th>
                                <th className="px-3 py-2">Campo</th>
                                <th className="px-3 py-2">Valor</th>
                              </tr>
                            </thead>
                            <tbody>
                              {diaryHistoryRows.map((row) => (
                                <tr
                                  key={`${row.cycleId}-${row.fieldCode}`}
                                  className="border-t border-line"
                                >
                                  <td className="px-3 py-2 font-mono text-xs">
                                    {row.at}
                                  </td>
                                  <td className="px-3 py-2">
                                    {row.outcomeName} · {row.fieldLabel}
                                  </td>
                                  <td className="px-3 py-2 font-semibold">
                                    {row.valueNumber}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  }
                  detailChart={
                    chartSeries.length === 0 || lineFields.length === 0 ? (
                      <EmptyState>Sem pontos no período.</EmptyState>
                    ) : (
                      <ChartBox heightClass="h-72 sm:h-96">
                        <LineChart
                          responsive
                          data={chartSeries}
                          margin={{ top: 8, right: 8, left: -8, bottom: 8 }}
                          style={chartFillStyle}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                          <XAxis
                            dataKey="date"
                            tick={AXIS_TICK}
                            tickFormatter={formatChartTick}
                            interval="preserveStartEnd"
                            minTickGap={28}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={AXIS_TICK}
                            width={36}
                          />
                          <Tooltip labelFormatter={(v) => formatChartTick(String(v))} />
                          {lineFields.map((f, i) => (
                            <Line
                              key={f.fieldCode}
                              type="linear"
                              dataKey={f.fieldCode}
                              name={fieldSeriesLabel(f)}
                              stroke={CHART_COLORS[i % CHART_COLORS.length]}
                              strokeWidth={2}
                              dot={{ r: 3 }}
                              connectNulls
                              isAnimationActive={false}
                            />
                          ))}
                        </LineChart>
                      </ChartBox>
                    )
                  }
                >
                  {fieldOptions.length === 0 ? (
                    <EmptyState>Nenhum campo numérico no período.</EmptyState>
                  ) : chartSeries.length === 0 || lineFields.length === 0 ? (
                    <EmptyState>Sem pontos no período selecionado.</EmptyState>
                  ) : (
                    <div className="flex min-w-0 flex-col gap-4 md:flex-row">
                      <ChartBox
                        heightClass="h-64 sm:h-72 md:h-80"
                        className="min-w-0 flex-1"
                      >
                        <LineChart
                          responsive
                          data={chartSeries}
                          margin={{ top: 8, right: 4, left: -12, bottom: 4 }}
                          style={chartFillStyle}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                          <XAxis
                            dataKey="date"
                            tick={AXIS_TICK}
                            tickFormatter={formatChartTick}
                            interval="preserveStartEnd"
                            minTickGap={28}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={AXIS_TICK}
                            width={32}
                          />
                          <Tooltip labelFormatter={(v) => formatChartTick(String(v))} />
                          {lineFields.map((f, i) => (
                            <Line
                              key={f.fieldCode}
                              type="linear"
                              dataKey={f.fieldCode}
                              name={fieldSeriesLabel(f)}
                              stroke={CHART_COLORS[i % CHART_COLORS.length]}
                              strokeWidth={2}
                              dot={{ r: 3 }}
                              connectNulls
                              isAnimationActive={false}
                            />
                          ))}
                        </LineChart>
                      </ChartBox>
                      <ChartLegend
                        items={lineFields.map((f, i) => ({
                          id: f.fieldCode,
                          label: fieldSeriesLabel(f),
                          color: CHART_COLORS[i % CHART_COLORS.length],
                        }))}
                      />
                    </div>
                  )}
                </ChartPanel>

                <ChartPanel
                  title="Frequência de preenchimento"
                  description="Ciclos completos, parciais e atrasados por dia."
                  insights={freqInsights}
                  detailChart={
                    freqChart.length === 0 ? (
                      <EmptyState>Sem ciclos no período.</EmptyState>
                    ) : (
                      <ChartBox heightClass="h-72 sm:h-96">
                        <BarChart
                          responsive
                          data={freqChart}
                          margin={{ top: 8, right: 8, left: -8, bottom: 4 }}
                          style={chartFillStyle}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                          <XAxis
                            dataKey="date"
                            tick={AXIS_TICK}
                            interval="preserveStartEnd"
                            minTickGap={28}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={AXIS_TICK}
                            width={36}
                          />
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                          <Bar
                            dataKey="completo"
                            fill="#0B4F56"
                            radius={4}
                            stackId="a"
                          />
                          <Bar
                            dataKey="parcial"
                            fill="#6B7C80"
                            radius={4}
                            stackId="a"
                          />
                          <Bar
                            dataKey="atrasado"
                            fill="#B53A3D"
                            radius={4}
                            stackId="a"
                          />
                        </BarChart>
                      </ChartBox>
                    )
                  }
                >
                  {freqChart.length === 0 ? (
                    <EmptyState>Sem ciclos no período.</EmptyState>
                  ) : (
                    <ChartBox heightClass="h-56 sm:h-72">
                      <BarChart
                        responsive
                        data={freqChart}
                        margin={{ top: 8, right: 4, left: -12, bottom: 0 }}
                        style={chartFillStyle}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                        <XAxis
                          dataKey="date"
                          tick={AXIS_TICK}
                          interval="preserveStartEnd"
                          minTickGap={28}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={AXIS_TICK}
                          width={32}
                        />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar
                          dataKey="completo"
                          fill="#0B4F56"
                          radius={4}
                          stackId="a"
                        />
                        <Bar
                          dataKey="parcial"
                          fill="#6B7C80"
                          radius={4}
                          stackId="a"
                        />
                        <Bar
                          dataKey="atrasado"
                          fill="#B53A3D"
                          radius={4}
                          stackId="a"
                        />
                      </BarChart>
                    </ChartBox>
                  )}
                </ChartPanel>

                <ChartPanel
                  title="Adesão à medicação"
                  description="Conforme, pulada, diferente e avulsa no período."
                  insights={medInsights}
                  toolbar={
                    data.medications.length ? (
                      <ChipSelect
                        title="Medicações"
                        options={data.medications.map((m) => ({
                          id: m.medicationId,
                          label: m.name,
                        }))}
                        values={activeMedIds}
                        onChange={(next) => setSelectedMeds(next)}
                      />
                    ) : undefined
                  }
                  detailFilters={
                    data.medications.length ? (
                      <ChipSelect
                        title="Medicações"
                        options={data.medications.map((m) => ({
                          id: m.medicationId,
                          label: m.name,
                        }))}
                        values={activeMedIds}
                        onChange={(next) => setSelectedMeds(next)}
                      />
                    ) : null
                  }
                  detailHistory={
                    <div>
                      <h4 className="mb-2 text-sm font-semibold text-text-strong">
                        Administrações (lado a lado)
                      </h4>
                      {adminRows.length === 0 ? (
                        <EmptyState>Sem administrações no filtro.</EmptyState>
                      ) : (
                        <div className="overflow-x-auto rounded-2xl border border-line">
                          <table className="w-full text-left text-sm">
                            <thead className="bg-soft text-xs uppercase text-muted">
                              <tr>
                                <th className="px-3 py-2">Quando</th>
                                <th className="px-3 py-2">Medicação</th>
                                <th className="px-3 py-2">Status</th>
                                <th className="px-3 py-2">Dose</th>
                              </tr>
                            </thead>
                            <tbody>
                              {adminRows.map((row) => (
                                <tr
                                  key={row.id}
                                  className="border-t border-line"
                                >
                                  <td className="px-3 py-2 font-mono text-xs">
                                    {new Date(
                                      row.administeredAt,
                                    ).toLocaleString("pt-BR")}
                                  </td>
                                  <td className="px-3 py-2">
                                    {row.medicationName ?? "—"}
                                  </td>
                                  <td className="px-3 py-2">{row.status}</td>
                                  <td className="px-3 py-2 text-muted">
                                    {row.actualDose ||
                                      row.medicationDose ||
                                      "—"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  }
                  detailChart={
                    data.medications.length === 0 || medChart.length === 0 ? (
                      <EmptyState>Selecione ao menos uma medicação.</EmptyState>
                    ) : (
                      <ChartBox heightClass="h-72 sm:h-96">
                        <BarChart
                          responsive
                          data={medChart}
                          margin={{ top: 8, right: 8, left: -8, bottom: 4 }}
                          style={chartFillStyle}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                          <XAxis
                            dataKey="date"
                            tick={AXIS_TICK}
                            interval="preserveStartEnd"
                            minTickGap={28}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={AXIS_TICK}
                            width={36}
                          />
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                          <Bar
                            dataKey="conforme"
                            fill="#1A9B86"
                            stackId="m"
                            radius={4}
                          />
                          <Bar
                            dataKey="pulada"
                            fill="#B53A3D"
                            stackId="m"
                            radius={4}
                          />
                          <Bar
                            dataKey="diferente"
                            fill="#C9852A"
                            stackId="m"
                            radius={4}
                          />
                          <Bar
                            dataKey="avulsa"
                            fill="#6B7C80"
                            stackId="m"
                            radius={4}
                          />
                        </BarChart>
                      </ChartBox>
                    )
                  }
                >
                  {data.medications.length === 0 ? (
                    <EmptyState>
                      Sem registros de medicação no período.
                    </EmptyState>
                  ) : medChart.length === 0 ? (
                    <EmptyState>Selecione ao menos uma medicação.</EmptyState>
                  ) : (
                    <ChartBox heightClass="h-56 sm:h-72">
                      <BarChart
                        responsive
                        data={medChart}
                        margin={{ top: 8, right: 4, left: -12, bottom: 0 }}
                        style={chartFillStyle}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                        <XAxis
                          dataKey="date"
                          tick={AXIS_TICK}
                          interval="preserveStartEnd"
                          minTickGap={28}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={AXIS_TICK}
                          width={32}
                        />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar
                          dataKey="conforme"
                          fill="#1A9B86"
                          stackId="m"
                          radius={4}
                        />
                        <Bar
                          dataKey="pulada"
                          fill="#B53A3D"
                          stackId="m"
                          radius={4}
                        />
                        <Bar
                          dataKey="diferente"
                          fill="#C9852A"
                          stackId="m"
                          radius={4}
                        />
                        <Bar
                          dataKey="avulsa"
                          fill="#6B7C80"
                          stackId="m"
                          radius={4}
                        />
                      </BarChart>
                    </ChartBox>
                  )}
                </ChartPanel>
              </>
            ) : (
              <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_260px]">
                <div className="min-w-0 space-y-4">
                  {narrativeStrip}
                  <SectionCard
                    title="Comparar medicação × desfechos"
                    description="Overlay de séries com marcadores de prescrição e resumo antes/depois."
                    actions={
                      <label className="flex items-center gap-2 text-sm font-semibold text-text-strong">
                        <input
                          type="checkbox"
                          className="accent-primary"
                          checked={showTimeline}
                          onChange={(e) => setShowTimeline(e.target.checked)}
                        />
                        Linha do tempo
                      </label>
                    }
                  >
                    <div className="mb-4 space-y-3">
                      {fieldOptions.length ? (
                        <ChipSelect
                          title="Desfechos"
                          colors={CHART_COLORS}
                          options={fieldOptions.map((f) => ({
                            id: f.fieldCode,
                            label: fieldSeriesLabel(f),
                          }))}
                          values={compareFieldCodes}
                          onChange={(next) =>
                            setCompareFields(next.slice(0, 3))
                          }
                        />
                      ) : null}
                      {data.medications.length ? (
                        <ChipSelect
                          title="Medicações"
                          options={data.medications.map((m) => ({
                            id: m.medicationId,
                            label: m.name,
                          }))}
                          values={compareMedIds}
                          onChange={(next) => setCompareMeds(next.slice(0, 3))}
                        />
                      ) : null}
                    </div>

                    {compareSummaries.length > 0 ? (
                      <div className="mb-4 flex flex-wrap gap-2">
                        {compareSummaries.map((s) => (
                          <span
                            key={s.key}
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                              s.tone === "up"
                                ? "bg-success-soft text-success"
                                : s.tone === "down"
                                  ? "bg-danger-soft text-danger"
                                  : "bg-soft text-muted"
                            }`}
                          >
                            {s.text}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mb-4 text-sm text-muted">
                        Resumos antes/depois aparecem quando a data de início da
                        medicação cai no período.
                      </p>
                    )}

                    {compareOverlay.length === 0 ? (
                      <EmptyState>
                        Selecione desfechos e medicações com dados no período.
                      </EmptyState>
                    ) : (
                      <ChartBox heightClass="h-64 sm:h-80 md:h-96">
                        <LineChart
                          responsive
                          data={compareOverlay}
                          margin={{ top: 8, right: 8, left: -8, bottom: 4 }}
                          style={chartFillStyle}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                          <XAxis
                            dataKey="date"
                            tick={AXIS_TICK}
                            tickFormatter={formatChartTick}
                            interval="preserveStartEnd"
                            minTickGap={28}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={AXIS_TICK}
                            width={36}
                          />
                          <Tooltip labelFormatter={(v) => formatChartTick(String(v))} />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                          {compareFieldMetas.map((f, i) => (
                            <Line
                              key={f.fieldCode}
                              type="linear"
                              dataKey={f.fieldCode}
                              name={fieldSeriesLabel(f)}
                              stroke={CHART_COLORS[i % CHART_COLORS.length]}
                              strokeWidth={2}
                              dot={{ r: 3 }}
                              connectNulls
                              isAnimationActive={false}
                            />
                          ))}
                          {compareMedMetas.map((m, i) => (
                            <Line
                              key={m.medicationId}
                              type="linear"
                              dataKey={`med_${m.medicationId}`}
                              name={`${m.name} (conforme)`}
                              stroke={
                                CHART_COLORS[(i + 3) % CHART_COLORS.length]
                              }
                              strokeDasharray="4 4"
                              strokeWidth={2}
                              dot={false}
                              connectNulls
                              isAnimationActive={false}
                            />
                          ))}
                          {showTimeline
                            ? timelineEvents
                                .filter((e) =>
                                  compareMedIds.includes(e.medicationId),
                                )
                                .map((e) => (
                                  <ReferenceLine
                                    key={`${e.medicationId}-${e.at}-${e.kind}`}
                                    x={e.at.slice(0, 10)}
                                    stroke="#C9852A"
                                    strokeDasharray="3 3"
                                    label={{
                                      value: e.name.slice(0, 8),
                                      position: "insideTopRight",
                                      fontSize: 10,
                                      fill: "#6B7C80",
                                    }}
                                  />
                                ))
                            : null}
                        </LineChart>
                      </ChartBox>
                    )}
                  </SectionCard>

                  <SectionCard
                    title="Frequência de crises e intercorrências"
                    description="Contagem diária no diário (sem campos de intensidade)."
                  >
                    <div className="mb-4 space-y-3">
                      <ChipSelect
                        title="Eventos"
                        colors={EVENT_FREQ_OPTIONS.map((o) => o.color)}
                        options={EVENT_FREQ_OPTIONS.map((o) => ({
                          id: o.id,
                          label: o.label,
                        }))}
                        values={compareEventCodes}
                        onChange={(next) => setCompareEvents(next)}
                      />
                    </div>

                    {eventFreqSummaries.length > 0 ? (
                      <div className="mb-4 flex flex-wrap gap-2">
                        {eventFreqSummaries.map((s) => (
                          <span
                            key={s.key}
                            className="rounded-full bg-soft px-2.5 py-1 text-xs font-semibold text-muted"
                          >
                            {s.text}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    {!compareEventMetas.length || eventFreqChart.length === 0 ? (
                      <EmptyState>
                        Selecione crises ou intercorrências com registros no
                        período.
                      </EmptyState>
                    ) : (
                      <ChartBox heightClass="h-56 sm:h-72 md:h-80">
                        <BarChart
                          responsive
                          data={eventFreqChart}
                          margin={{ top: 8, right: 8, left: -8, bottom: 4 }}
                          style={chartFillStyle}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                          <XAxis
                            dataKey="date"
                            tick={AXIS_TICK}
                            interval="preserveStartEnd"
                            minTickGap={28}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={AXIS_TICK}
                            width={36}
                          />
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                          {compareEventMetas.map((o) => (
                            <Bar
                              key={o.dataKey}
                              dataKey={o.dataKey}
                              name={o.label}
                              fill={o.color}
                              radius={3}
                              maxBarSize={28}
                            />
                          ))}
                        </BarChart>
                      </ChartBox>
                    )}
                  </SectionCard>
                </div>

                <SectionCard title="Linha do tempo">
                  {!showTimeline ? (
                    <p className="text-sm text-muted">
                      Ative o toggle para ver eventos de medicação.
                    </p>
                  ) : timelineQuery.isLoading ? (
                    <div className="space-y-3" role="status" aria-label="Carregando linha do tempo">
                      {Array.from({ length: 4 }, (_, i) => (
                        <Skeleton key={i} className="h-14 w-full rounded-2xl" />
                      ))}
                    </div>
                  ) : timelineEvents.length === 0 ? (
                    <EmptyState>
                      Sem eventos de medicação no período.
                    </EmptyState>
                  ) : (
                    <ol className="space-y-3">
                      {timelineEvents.map((ev) => (
                        <li
                          key={`${ev.medicationId}-${ev.at}-${ev.kind}-${ev.summary}`}
                          className="rounded-2xl border border-line bg-soft/40 px-3 py-2 text-sm"
                        >
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                            {kindLabel(ev.kind)} ·{" "}
                            {new Date(ev.at).toLocaleDateString("pt-BR")}
                          </p>
                          <p className="mt-1 font-semibold text-text-strong">
                            {ev.name}
                          </p>
                          <p className="mt-0.5 text-xs text-muted">
                            {ev.summary}
                          </p>
                          {ev.dose || ev.previousDose ? (
                            <p className="mt-1 text-xs text-muted">
                              {ev.previousDose ? `${ev.previousDose} → ` : ""}
                              {ev.dose ?? "—"}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ol>
                  )}
                </SectionCard>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function AnalysisPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AnalysisPageContent />
    </Suspense>
  );
}
