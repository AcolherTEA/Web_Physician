"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";

import { DiaryCycleDetailModal } from "@/components/diary-cycle-detail-modal";
import { SoftDateField } from "@/components/soft-date-field";
import { PageSkeleton, Skeleton } from "@/components/skeleton";
import {
  Badge,
  ChipSelect,
  EmptyState,
  ErrorText,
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
import { useAuthStore } from "@/stores/auth-store";

type Tab = "diary" | "meds";
type MedFilter = "ALL" | "PRESCRIBED" | "ADHOC";
type Period = "7" | "30" | "90" | "custom";

function daysAgoIso(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function medicationKey(a: Pick<Administration, "medicationId" | "medicationName">) {
  if (a.medicationId) return `id:${a.medicationId}`;
  const name = (a.medicationName || "").trim().toLowerCase();
  return name ? `name:${name}` : "name:desconhecido";
}

function medicationLabel(a: Pick<Administration, "medicationName">) {
  return (a.medicationName || "").trim() || "Medicamento";
}

function fillLabel(status: string, late: boolean) {
  const base =
    status === "COMPLETE"
      ? "Completo"
      : status === "PARTIAL"
        ? "Parcial"
        : status === "PENDING"
          ? "Pendente"
          : status;
  return late ? `${base} · atrasado` : base;
}

function fillVariant(status: string, late: boolean): "success" | "pending" | "crisis" | "muted" {
  if (late) return "crisis";
  if (status === "COMPLETE") return "success";
  if (status === "PARTIAL") return "pending";
  return "muted";
}

function adminKind(status: string): "ADHOC" | "PRESCRIBED" {
  return status === "ADHOC" ? "ADHOC" : "PRESCRIBED";
}

function adminStatusLabel(status: string) {
  switch (status) {
    case "AS_PLANNED":
      return "Conforme prescrito";
    case "DIFFERENT":
      return "Dose diferente";
    case "SKIPPED":
      return "Pulada";
    case "ADHOC":
      return "Avulsa";
    default:
      return status;
  }
}

function adminStatusVariant(status: string): "success" | "pending" | "crisis" | "muted" | "default" {
  switch (status) {
    case "AS_PLANNED":
      return "success";
    case "DIFFERENT":
      return "pending";
    case "SKIPPED":
      return "crisis";
    case "ADHOC":
      return "default";
    default:
      return "muted";
  }
}

function formatWhen(iso?: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  } catch {
    return iso;
  }
}

function PatientHistoryInner() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);
  const [tab, setTab] = useState<Tab>("diary");
  const [period, setPeriod] = useState<Period>("30");
  const [customFrom, setCustomFrom] = useState(() => daysAgoIso(30));
  const [customTo, setCustomTo] = useState(() => todayIso());
  const [outcomeFilter, setOutcomeFilter] = useState<string[]>([]);
  const [medFilter, setMedFilter] = useState<MedFilter>("ALL");
  const [medicationFilter, setMedicationFilter] = useState<string[]>([]);
  const [selectedCycle, setSelectedCycle] = useState<DiaryHistoryItem | null>(null);

  const from = period === "custom" ? customFrom : daysAgoIso(Number(period));
  const to = period === "custom" ? customTo : todayIso();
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

  const filteredDiary = useMemo(() => {
    if (!outcomeFilter.length) return diaryItems;
    const set = new Set(outcomeFilter);
    return diaryItems.filter((i) => set.has(i.outcomeCode));
  }, [diaryItems, outcomeFilter]);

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
          description="Filtre por período e por um ou mais desfechos."
          actions={
            outcomeOptions.length ? (
              <ChipSelect
                title="Desfechos"
                options={outcomeOptions}
                values={outcomeFilter}
                onChange={setOutcomeFilter}
              />
            ) : null
          }
        >
          <ErrorText>{diaryQuery.error ? authErrorMessage(diaryQuery.error) : null}</ErrorText>
          {outcomeFilter.length > 0 ? (
            <p className="mb-3 text-xs text-muted">
              Filtrando {outcomeFilter.length} desfecho(s).{" "}
              <button
                type="button"
                className="font-semibold text-primary underline-offset-2 hover:underline"
                onClick={() => setOutcomeFilter([])}
              >
                Limpar filtro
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
                ? "Nenhum registro nos desfechos selecionados."
                : "Nenhum registro de diário neste período."}
            </EmptyState>
          ) : (
            <ol className="space-y-3">
              {filteredDiary.map((item) => (
                <li key={item.cycleId}>
                  <button
                    type="button"
                    onClick={() => setSelectedCycle(item)}
                    className="flex w-full items-start gap-3 rounded-2xl border border-line bg-soft/40 p-4 text-left transition hover:border-primary/40 hover:bg-primary-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    aria-label={`Abrir detalhes de ${item.outcomeName || item.outcomeCode} em ${item.periodStart}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-text-strong">
                            {item.outcomeName || item.outcomeCode || "Registro"}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-muted">{item.outcomeCode}</p>
                        </div>
                        <Badge variant={fillVariant(item.fillStatus, item.late)}>
                          {fillLabel(item.fillStatus, item.late)}
                        </Badge>
                      </div>
                      <p className="mt-2 text-sm text-muted">
                        {item.periodStart}
                        {item.periodEnd !== item.periodStart ? ` → ${item.periodEnd}` : ""}
                        {item.savedAt ? ` · salvo ${formatWhen(item.savedAt)}` : ""}
                      </p>
                    </div>
                    <ChevronRight size={18} className="mt-1 shrink-0 text-muted" aria-hidden />
                  </button>
                </li>
              ))}
            </ol>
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
          <ErrorText>{adminsQuery.error ? authErrorMessage(adminsQuery.error) : null}</ErrorText>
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
            <ol className="space-y-3">
              {filteredAdmins.map((a) => (
                <AdminRow key={a.id} admin={a} />
              ))}
            </ol>
          )}
        </SectionCard>
      )}

      <DiaryCycleDetailModal
        patientId={patientId}
        item={selectedCycle}
        open={!!selectedCycle}
        onClose={() => setSelectedCycle(null)}
      />
    </div>
  );
}

function AdminRow({ admin: a }: { admin: Administration }) {
  const kind = adminKind(a.status);
  return (
    <li className="rounded-2xl border border-line bg-soft/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-text-strong">
            {a.medicationName || "Medicamento"}
            {a.medicationDose || a.actualDose ? (
              <span className="font-normal text-muted">
                {" "}
                · {a.actualDose || a.medicationDose}
              </span>
            ) : null}
          </p>
          <p className="mt-1 text-sm text-muted">{formatWhen(a.administeredAt)}</p>
          {a.actualNotes ? <p className="mt-1 text-sm text-text">{a.actualNotes}</p> : null}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge variant={kind === "ADHOC" ? "default" : "muted"}>
            {kind === "ADHOC" ? "Avulsa" : "Prescrita"}
          </Badge>
          <Badge variant={adminStatusVariant(a.status)}>{adminStatusLabel(a.status)}</Badge>
        </div>
      </div>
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
