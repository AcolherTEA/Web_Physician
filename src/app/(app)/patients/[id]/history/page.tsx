"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";

import { AdministrationDetailModal } from "@/components/administration-detail-modal";
import { DiaryCycleDetailModal } from "@/components/diary-cycle-detail-modal";
import { SoftDateField } from "@/components/soft-date-field";
import { PageSkeleton, QueryErrorState, Skeleton } from "@/components/skeleton";
import {
  Badge,
  ChipSelect,
  EmptyState,
  PageHeader,
  SectionCard,
  SegmentedControl,
} from "@/components/ui";
import {
  listAdministrations,
  listDiaryHistory,
  listMedications,
  listOutcomeCatalog,
  type Administration,
  type DiaryHistoryItem,
} from "@/lib/api/clinical";
import { authErrorMessage } from "@/lib/api/client";
import { MAX_PAGE_SIZE, pageContent } from "@/lib/api/pagination";
import {
  adminStatusBadge,
  adminStatusLabel,
  diaryFillBadge,
  diaryFillLabelWithLate,
} from "@/lib/display-status";
import {
  dateKeyFortalezaFromIso,
  daysAgoKeyFortaleza,
  formatDateKeyPt,
  formatDateTimePt,
  todayKeyFortaleza,
} from "@/lib/fortaleza-date";
import { useAuthStore } from "@/stores/auth-store";

type Tab = "diary" | "meds";
type MedFilter = "ALL" | "PRESCRIBED" | "ADHOC";
type Period = "7" | "30" | "90" | "custom";
type CadenceFilter = "ALL" | "DAILY" | "WEEKLY" | "MONTHLY" | "ADHOC";

function medicationKey(a: Pick<Administration, "medicationId" | "medicationName">) {
  if (a.medicationId) return `id:${a.medicationId}`;
  const name = (a.medicationName || "").trim().toLowerCase();
  return name ? `name:${name}` : "name:desconhecido";
}

function medicationLabel(a: Pick<Administration, "medicationName">) {
  return (a.medicationName || "").trim() || "Medicamento";
}

function adminKind(status: string): "ADHOC" | "PRESCRIBED" {
  return status === "ADHOC" ? "ADHOC" : "PRESCRIBED";
}

function formatWhen(iso?: string | null) {
  if (!iso) return "—";
  return formatDateTimePt(iso);
}

function formatDayHeading(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  const label = date.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function normalizeCadence(cadence?: string | null): CadenceFilter | "OTHER" {
  switch ((cadence ?? "").toUpperCase()) {
    case "DAILY":
      return "DAILY";
    case "WEEKLY":
      return "WEEKLY";
    case "MONTHLY":
      return "MONTHLY";
    case "ADHOC":
      return "ADHOC";
    default:
      return "OTHER";
  }
}

function cadenceLabel(cadence?: string | null) {
  switch (normalizeCadence(cadence)) {
    case "DAILY":
      return "Diário";
    case "WEEKLY":
      return "Semanal";
    case "MONTHLY":
      return "Mensal";
    case "ADHOC":
      return "Sob demanda";
    default:
      return cadence?.trim() ? cadence : null;
  }
}

function cadenceBadgeVariant(
  cadence?: string | null,
): "default" | "muted" | "pending" | "success" {
  switch (normalizeCadence(cadence)) {
    case "WEEKLY":
      return "default";
    case "MONTHLY":
      return "pending";
    case "ADHOC":
      return "success";
    case "DAILY":
    default:
      return "muted";
  }
}

function cadenceRank(cadence?: string | null) {
  switch (normalizeCadence(cadence)) {
    case "DAILY":
      return 0;
    case "WEEKLY":
      return 1;
    case "MONTHLY":
      return 2;
    case "ADHOC":
      return 3;
    default:
      return 4;
  }
}

function groupByDayKey<T>(items: T[], keyFn: (item: T) => string): Array<[string, T[]]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = keyFn(item);
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }
  return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
}

function PatientHistoryInner() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);
  const [tab, setTab] = useState<Tab>("diary");
  const [period, setPeriod] = useState<Period>("30");
  const [customFrom, setCustomFrom] = useState(() => daysAgoKeyFortaleza(30));
  const [customTo, setCustomTo] = useState(() => todayKeyFortaleza());
  const [outcomeFilter, setOutcomeFilter] = useState<string[]>([]);
  const [cadenceFilter, setCadenceFilter] = useState<CadenceFilter>("ALL");
  const [medFilter, setMedFilter] = useState<MedFilter>("ALL");
  const [medicationFilter, setMedicationFilter] = useState<string[]>([]);
  const [selectedCycle, setSelectedCycle] = useState<DiaryHistoryItem | null>(null);
  const [selectedAdmin, setSelectedAdmin] = useState<Administration | null>(null);

  const from = period === "custom" ? customFrom : daysAgoKeyFortaleza(Number(period));
  const to = period === "custom" ? customTo : todayKeyFortaleza();
  const serverOutcomeCode = outcomeFilter.length === 1 ? outcomeFilter[0] : undefined;

  const diaryQuery = useQuery({
    queryKey: ["patient-history", patientId, from, to, serverOutcomeCode],
    queryFn: () =>
      listDiaryHistory(patientId, serverOutcomeCode, from, to, { size: MAX_PAGE_SIZE }),
    enabled: !!session && !!patientId && !!from && !!to,
  });

  const catalogQuery = useQuery({
    queryKey: ["outcome-catalog"],
    queryFn: () => listOutcomeCatalog(),
    enabled: !!session,
  });

  const adminsQuery = useQuery({
    queryKey: ["administrations", patientId, "history", from, to],
    queryFn: () => listAdministrations(patientId, from, to, { size: MAX_PAGE_SIZE }),
    enabled: !!session && !!patientId && !!from && !!to,
  });

  const medicationsQuery = useQuery({
    queryKey: ["medications", patientId],
    queryFn: () => listMedications(patientId),
    enabled: !!session && !!patientId && tab === "meds",
  });

  const diaryItems = pageContent(diaryQuery.data);

  const outcomeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of catalogQuery.data ?? []) {
      map.set(o.code, o.name);
    }
    for (const item of diaryItems) {
      if (item.outcomeCode && !map.has(item.outcomeCode)) {
        map.set(item.outcomeCode, item.outcomeName || item.outcomeCode);
      }
    }
    return Array.from(map.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  }, [catalogQuery.data, diaryItems]);

  const diaryAfterOutcome = useMemo(() => {
    if (!outcomeFilter.length) return diaryItems;
    const set = new Set(outcomeFilter);
    return diaryItems.filter((i) => set.has(i.outcomeCode));
  }, [diaryItems, outcomeFilter]);

  const cadenceCounts = useMemo(() => {
    const counts = { ALL: 0, DAILY: 0, WEEKLY: 0, MONTHLY: 0, ADHOC: 0 };
    for (const item of diaryAfterOutcome) {
      counts.ALL += 1;
      const key = normalizeCadence(item.cadence);
      if (key === "DAILY" || key === "WEEKLY" || key === "MONTHLY" || key === "ADHOC") {
        counts[key] += 1;
      }
    }
    return counts;
  }, [diaryAfterOutcome]);

  const filteredDiary = useMemo(() => {
    const list =
      cadenceFilter === "ALL"
        ? [...diaryAfterOutcome]
        : diaryAfterOutcome.filter((i) => normalizeCadence(i.cadence) === cadenceFilter);
    list.sort((a, b) => {
      const day = (b.periodStart || "").localeCompare(a.periodStart || "");
      if (day) return day;
      const cad = cadenceRank(a.cadence) - cadenceRank(b.cadence);
      if (cad) return cad;
      return (a.outcomeName || a.outcomeCode || "").localeCompare(
        b.outcomeName || b.outcomeCode || "",
        "pt-BR",
      );
    });
    return list;
  }, [diaryAfterOutcome, cadenceFilter]);

  const diaryByDay = useMemo(
    () =>
      groupByDayKey(filteredDiary, (item) =>
        (item.periodStart || "").slice(0, 10) || "sem-data",
      ),
    [filteredDiary],
  );

  const administrations = pageContent(adminsQuery.data);

  const medicationOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of medicationsQuery.data ?? []) {
      const key = `id:${m.id}`;
      map.set(key, m.name.trim() || "Medicamento");
    }
    for (const a of administrations) {
      const key = medicationKey(a);
      if (!map.has(key)) map.set(key, medicationLabel(a));
    }
    return Array.from(map.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  }, [medicationsQuery.data, administrations]);

  const filteredAdmins = useMemo(() => {
    let list = [...administrations].sort(
      (a, b) => new Date(b.administeredAt).getTime() - new Date(a.administeredAt).getTime(),
    );
    if (medFilter === "ADHOC") {
      list = list.filter((a) => adminKind(a.status) === "ADHOC");
    } else if (medFilter === "PRESCRIBED") {
      list = list.filter((a) => adminKind(a.status) === "PRESCRIBED");
    }
    if (medicationFilter.length > 0) {
      const set = new Set(medicationFilter);
      list = list.filter((a) => set.has(medicationKey(a)));
    }
    return list;
  }, [administrations, medFilter, medicationFilter]);

  const adminsByDay = useMemo(
    () =>
      groupByDayKey(filteredAdmins, (a) =>
        a.administeredAt ? dateKeyFortalezaFromIso(a.administeredAt) : "sem-data",
      ),
    [filteredAdmins],
  );

  const medCounts = useMemo(() => {
    const base =
      medicationFilter.length === 0
        ? administrations
        : administrations.filter((a) => new Set(medicationFilter).has(medicationKey(a)));
    let prescribed = 0;
    let adhoc = 0;
    for (const a of base) {
      if (adminKind(a.status) === "ADHOC") adhoc += 1;
      else prescribed += 1;
    }
    return { prescribed, adhoc, all: base.length };
  }, [administrations, medicationFilter]);

  const periodBar = (
    <div className="mb-5 flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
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

  return (
    <div>
      <PageHeader
        title="Registro"
        display
        subtitle="Histórico de diários e de administrações de medicação."
      />

      <SegmentedControl
        className="mb-5 w-full sm:w-auto"
        variant="emphasis"
        value={tab}
        onChange={setTab}
        options={[
          { value: "diary", label: "Diário" },
          { value: "meds", label: "Medicações" },
        ]}
      />

      {periodBar}

      {tab === "diary" ? (
        <SectionCard
          title="Histórico do diário"
          description="Agrupado por dia. Filtre por cadência (diário, semanal, mensal) e por desfecho."
          actions={
            <div className="flex flex-col items-stretch gap-2 sm:items-end">
              <SegmentedControl
                value={cadenceFilter}
                onChange={setCadenceFilter}
                options={[
                  { value: "ALL", label: `Todas (${cadenceCounts.ALL})` },
                  { value: "DAILY", label: `Diário (${cadenceCounts.DAILY})` },
                  { value: "WEEKLY", label: `Semanal (${cadenceCounts.WEEKLY})` },
                  { value: "MONTHLY", label: `Mensal (${cadenceCounts.MONTHLY})` },
                  ...(cadenceCounts.ADHOC > 0
                    ? [{ value: "ADHOC" as const, label: `Sob demanda (${cadenceCounts.ADHOC})` }]
                    : []),
                ]}
              />
              {outcomeOptions.length ? (
                <ChipSelect
                  title="Desfechos"
                  options={outcomeOptions}
                  values={outcomeFilter}
                  onChange={setOutcomeFilter}
                />
              ) : null}
            </div>
          }
        >
          {diaryQuery.error ? (
            <QueryErrorState
              message={authErrorMessage(diaryQuery.error)}
              onRetry={() => void diaryQuery.refetch()}
            />
          ) : null}
          {outcomeFilter.length > 0 || cadenceFilter !== "ALL" ? (
            <p className="mb-3 text-xs text-muted">
              {[
                outcomeFilter.length
                  ? `${outcomeFilter.length} desfecho(s)`
                  : null,
                cadenceFilter !== "ALL" ? cadenceLabel(cadenceFilter) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
              .{" "}
              <button
                type="button"
                className="font-semibold text-primary underline-offset-2 hover:underline"
                onClick={() => {
                  setOutcomeFilter([]);
                  setCadenceFilter("ALL");
                }}
              >
                Limpar filtros
              </button>
            </p>
          ) : null}
          {diaryQuery.isLoading ? (
            <div className="space-y-3" role="status" aria-label="Carregando histórico">
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} className="h-24 w-full rounded-2xl" />
              ))}
            </div>
          ) : !filteredDiary.length ? (
            <EmptyState>
              {diaryItems.length
                ? "Nenhum registro neste filtro."
                : "Nenhum registro de diário neste período."}
            </EmptyState>
          ) : (
            <div className="space-y-8">
              {diaryByDay.map(([dayKey, items]) => (
                <section key={dayKey} aria-labelledby={`diary-day-${dayKey}`}>
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <h3
                      id={`diary-day-${dayKey}`}
                      className="font-display text-base font-semibold tracking-tight text-text-strong sm:text-lg"
                    >
                      {dayKey === "sem-data" ? "Sem data" : formatDayHeading(dayKey)}
                    </h3>
                    <p className="text-xs text-muted">
                      {items.length} registro{items.length === 1 ? "" : "s"}
                      {dayKey !== "sem-data" ? ` · ${formatDateKeyPt(dayKey)}` : ""}
                    </p>
                  </div>
                  <ol className="space-y-3">
                    {items.map((item) => {
                      const cadence = cadenceLabel(item.cadence);
                      const cadenceKey = normalizeCadence(item.cadence);
                      const startKey = (item.periodStart || "").slice(0, 10);
                      const endKey = (item.periodEnd || "").slice(0, 10);
                      const multiDay =
                        !!startKey &&
                        !!endKey &&
                        startKey !== endKey &&
                        (cadenceKey === "WEEKLY" || cadenceKey === "MONTHLY");
                      return (
                        <li key={item.cycleId}>
                          <button
                            type="button"
                            onClick={() => setSelectedCycle(item)}
                            className="flex w-full items-start gap-3 rounded-2xl border border-line bg-soft/40 p-4 text-left transition hover:border-primary/40 hover:bg-primary-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                            aria-label={`Abrir detalhes de ${item.outcomeName || item.outcomeCode}${cadence ? `, ${cadence}` : ""} em ${item.periodStart}`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <p className="font-semibold text-text-strong">
                                    {item.outcomeName || item.outcomeCode || "Registro"}
                                  </p>
                                  <p className="mt-0.5 font-mono text-xs text-muted">
                                    {item.outcomeCode}
                                    {cadence ? ` · ${cadence}` : ""}
                                  </p>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {cadence ? (
                                    <Badge variant={cadenceBadgeVariant(item.cadence)}>
                                      {cadence}
                                    </Badge>
                                  ) : null}
                                  <Badge variant={diaryFillBadge(item.fillStatus, item.late)}>
                                    {diaryFillLabelWithLate(item.fillStatus, item.late)}
                                  </Badge>
                                </div>
                              </div>
                              <p className="mt-2 text-sm text-muted">
                                {[
                                  multiDay
                                    ? `Período ${formatDateKeyPt(startKey)} → ${formatDateKeyPt(endKey)}`
                                    : startKey
                                      ? `Dia ${formatDateKeyPt(startKey)}`
                                      : null,
                                  item.savedAt ? `salvo ${formatWhen(item.savedAt)}` : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ") || "—"}
                              </p>
                            </div>
                            <ChevronRight
                              size={18}
                              className="mt-1 shrink-0 text-muted"
                              aria-hidden
                            />
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ))}
            </div>
          )}
        </SectionCard>
      ) : (
        <SectionCard
          title="Administrações"
          description="Filtre por período, tipo e por uma ou mais medicações prescritas ou registradas."
          actions={
            <div className="flex flex-col items-stretch gap-2 sm:items-end">
              <SegmentedControl
                value={medFilter}
                onChange={setMedFilter}
                options={[
                  { value: "ALL", label: `Todas (${medCounts.all})` },
                  { value: "PRESCRIBED", label: `Prescritas (${medCounts.prescribed})` },
                  { value: "ADHOC", label: `Avulsas (${medCounts.adhoc})` },
                ]}
              />
              {medicationOptions.length ? (
                <ChipSelect
                  title="Medicações"
                  options={medicationOptions}
                  values={medicationFilter}
                  onChange={setMedicationFilter}
                />
              ) : null}
            </div>
          }
        >
          {adminsQuery.error ? (
            <QueryErrorState
              message={authErrorMessage(adminsQuery.error)}
              onRetry={() => void adminsQuery.refetch()}
            />
          ) : null}
          {medicationFilter.length > 0 ? (
            <p className="mb-3 text-xs text-muted">
              Filtrando {medicationFilter.length} medicação(ões).{" "}
              <button
                type="button"
                className="font-semibold text-primary underline-offset-2 hover:underline"
                onClick={() => setMedicationFilter([])}
              >
                Limpar filtro
              </button>
            </p>
          ) : null}
          {adminsQuery.isLoading ? (
            <div className="space-y-3" role="status" aria-label="Carregando administrações">
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} className="h-20 w-full rounded-2xl" />
              ))}
            </div>
          ) : !filteredAdmins.length ? (
            <EmptyState>
              {administrations.length
                ? "Nenhuma administração neste filtro."
                : "Nenhuma administração neste período."}
            </EmptyState>
          ) : (
            <div className="space-y-8">
              {adminsByDay.map(([dayKey, items]) => (
                <section key={dayKey} aria-labelledby={`meds-day-${dayKey}`}>
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <h3
                      id={`meds-day-${dayKey}`}
                      className="font-display text-base font-semibold tracking-tight text-text-strong sm:text-lg"
                    >
                      {dayKey === "sem-data" ? "Sem data" : formatDayHeading(dayKey)}
                    </h3>
                    <p className="text-xs text-muted">
                      {items.length} administração{items.length === 1 ? "" : "ões"}
                      {dayKey !== "sem-data" ? ` · ${formatDateKeyPt(dayKey)}` : ""}
                    </p>
                  </div>
                  <ol className="space-y-3">
                    {items.map((a) => (
                      <AdminRow
                        key={a.id}
                        admin={a}
                        onOpen={() => setSelectedAdmin(a)}
                      />
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      <DiaryCycleDetailModal
        patientId={patientId}
        item={selectedCycle}
        open={!!selectedCycle}
        onClose={() => setSelectedCycle(null)}
      />
      <AdministrationDetailModal
        admin={selectedAdmin}
        open={!!selectedAdmin}
        onClose={() => setSelectedAdmin(null)}
      />
    </div>
  );
}

function AdminRow({
  admin: a,
  onOpen,
}: {
  admin: Administration;
  onOpen: () => void;
}) {
  const kind = adminKind(a.status);
  const prescribed = (a.medicationDose || "").trim();
  const actual = (a.actualDose || "").trim();
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/,/g, ".")
      .replace(/\s+/g, " ")
      .replace(/\s*(mg|ml|g|mcg|gotas|cápsulas|capsulas|comprimidos|sachês|saches|ui|jatos)\s*$/i, "")
      .trim();
  const sameAmount =
    !!prescribed && !!actual && norm(prescribed) === norm(actual);
  const showDiff = a.status === "DIFFERENT" && !sameAmount;
  const doseLine = showDiff
    ? `${prescribed || "—"} → ${actual || "não informada"}`
    : actual || prescribed || null;

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-start gap-3 rounded-2xl border border-line bg-soft/40 p-4 text-left transition hover:border-primary/40 hover:bg-primary-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        aria-label={`Abrir detalhes de ${a.medicationName || "medicação"}`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-semibold text-text-strong">
                {a.medicationName || "Medicamento"}
                {doseLine ? (
                  <span className="font-normal text-muted"> · {doseLine}</span>
                ) : null}
              </p>
              <p className="mt-1 text-sm text-muted">{formatWhen(a.administeredAt)}</p>
              {a.actualNotes ? (
                <p className="mt-1 line-clamp-2 text-sm text-text">{a.actualNotes}</p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant={kind === "ADHOC" ? "default" : "muted"}>
                {kind === "ADHOC" ? "Avulsa" : "Prescrita"}
              </Badge>
              <Badge variant={adminStatusBadge(a.status)}>{adminStatusLabel(a.status)}</Badge>
            </div>
          </div>
        </div>
        <ChevronRight size={18} className="mt-1 shrink-0 text-muted" aria-hidden />
      </button>
    </li>
  );
}

export default function PatientHistoryPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PatientHistoryInner />
    </Suspense>
  );
}
