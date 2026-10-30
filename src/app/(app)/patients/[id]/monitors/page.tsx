"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";

import { PageSkeleton, QueryErrorState } from "@/components/skeleton";
import { useToast } from "@/components/toast";
import {
  Badge,
  Button,
  EmptyState,
  HistoryBackButton,
  SectionCard,
} from "@/components/ui";
import {
  listOutcomeCatalog,
  listOutcomeMonitors,
  saveOutcomeMonitors,
  type OutcomeCatalogItem,
  type OutcomeMonitor,
  type SaveOutcomeMonitorItem,
} from "@/lib/api/clinical";
import { friendlyError } from "@/lib/api/client";
import { resolveUiColor } from "@/lib/distribution";
import { useAuthStore } from "@/stores/auth-store";

function cadenceLabel(cadence?: string | null) {
  switch ((cadence ?? "").toUpperCase()) {
    case "DAILY":
      return "Diário";
    case "WEEKLY":
      return "Semanal";
    case "MONTHLY":
      return "Mensal";
    case "ADHOC":
      return "Sob demanda";
    default:
      return cadence || "—";
  }
}

function resolveWeekday(
  cadence: string,
  prev?: number | null,
  catalogDefault?: number | null,
) {
  if (cadence.toUpperCase() !== "WEEKLY") return prev ?? catalogDefault ?? null;
  return prev ?? catalogDefault ?? 1;
}

function buildSavePayload(
  catalog: OutcomeCatalogItem[],
  existing: OutcomeMonitor[],
  selected: Set<string>,
): SaveOutcomeMonitorItem[] {
  const byCode = new Map(existing.map((m) => [m.outcomeCode, m]));
  const monitors: SaveOutcomeMonitorItem[] = [];

  for (const c of catalog.filter((x) => x.defaultCadence !== "ADHOC")) {
    const prev = byCode.get(c.code);
    const cadence = prev?.cadence ?? c.defaultCadence ?? "DAILY";
    monitors.push({
      outcomeCode: c.code,
      cadence,
      weekday: resolveWeekday(cadence, prev?.weekday, c.defaultWeekday),
      dueDayOfMonth: prev?.dueDayOfMonth ?? c.defaultDueDay ?? null,
      dueTime: prev?.dueTime ?? c.defaultDueTime ?? null,
      active: selected.has(c.code),
    });
  }

  for (const c of catalog.filter((x) => x.mandatory || x.defaultCadence === "ADHOC")) {
    if (monitors.some((m) => m.outcomeCode === c.code)) continue;
    const prev = byCode.get(c.code);
    const cadence = prev?.cadence ?? c.defaultCadence ?? "ADHOC";
    monitors.push({
      outcomeCode: c.code,
      cadence,
      weekday: resolveWeekday(cadence, prev?.weekday, c.defaultWeekday),
      dueDayOfMonth: prev?.dueDayOfMonth ?? c.defaultDueDay ?? null,
      dueTime: prev?.dueTime ?? c.defaultDueTime ?? null,
      active: c.mandatory ? true : selected.has(c.code),
    });
  }

  return monitors;
}

function OutcomeToggleRow({
  item,
  checked,
  locked,
  onToggle,
}: {
  item: OutcomeCatalogItem;
  checked: boolean;
  locked?: boolean;
  onToggle?: () => void;
}) {
  const content = (
    <>
      <span
        className="mt-1 h-3 w-3 shrink-0 rounded-full"
        style={{ backgroundColor: resolveUiColor(item.uiColor) }}
        aria-hidden
      />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text-strong">{item.name}</span>
        <span className="mt-0.5 block text-xs text-muted">
          {cadenceLabel(item.defaultCadence)}
          {item.description ? ` · ${item.description}` : ""}
        </span>
      </span>
      <span
        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
          checked
            ? "border-primary bg-primary text-on-primary"
            : "border-line bg-card text-transparent"
        }`}
        aria-hidden
      >
        <Check size={14} strokeWidth={2.5} />
      </span>
    </>
  );

  if (locked) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-amber/30 bg-amber-soft/40 px-4 py-3">
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={checked}
      className={`flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
        checked
          ? "border-primary/40 bg-primary-soft/50"
          : "border-line/80 bg-soft/40 hover:border-primary/25 hover:bg-soft"
      }`}
    >
      {content}
    </button>
  );
}

function PatientMonitorsEditor({
  patientId,
  catalog,
  existingMonitors,
  initialActive,
}: {
  patientId: string;
  catalog: OutcomeCatalogItem[];
  existingMonitors: OutcomeMonitor[];
  initialActive: string[];
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [selected, setSelected] = useState(() => new Set(initialActive));

  const mandatory = useMemo(
    () => catalog.filter((c) => c.mandatory),
    [catalog],
  );
  const scheduled = useMemo(
    () => catalog.filter((c) => c.defaultCadence !== "ADHOC" && !c.mandatory),
    [catalog],
  );
  const optionalAdhoc = useMemo(
    () => catalog.filter((c) => c.defaultCadence === "ADHOC" && !c.mandatory),
    [catalog],
  );

  const save = useMutation({
    mutationFn: () => saveOutcomeMonitors(patientId, buildSavePayload(catalog, existingMonitors, selected)),
    onSuccess: async () => {
      toast.success("Acompanhamento atualizado.");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["outcome-monitors", patientId] }),
        qc.invalidateQueries({ queryKey: ["patient-analytics", patientId] }),
        qc.invalidateQueries({ queryKey: ["diary-board", patientId] }),
        qc.invalidateQueries({ queryKey: ["patient-history", patientId] }),
        qc.invalidateQueries({ queryKey: ["adhoc-outcomes", patientId] }),
        qc.invalidateQueries({ queryKey: ["continuity", patientId] }),
        qc.invalidateQueries({ queryKey: ["continuity-fill-card", patientId] }),
        qc.invalidateQueries({ queryKey: ["insights", patientId] }),
      ]);
    },
    onError: (err) => toast.error(friendlyError(err)),
  });

  function toggle(code: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start gap-3">
        <HistoryBackButton fallbackHref={`/patients/${patientId}/care`} />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-semibold text-text-strong">
            Desfechos acompanhados
          </h1>
          <p className="mt-1 text-sm text-muted">
            Defina o que a família preenche no diário. Crise e intercorrência ficam sempre
            disponíveis.
          </p>
        </div>
        <Button type="button" onClick={() => save.mutate()} disabled={save.isPending || !catalog.length}>
          {save.isPending ? "Salvando…" : "Salvar"}
        </Button>
      </div>

      {mandatory.length ? (
        <SectionCard
          title="Sempre no perfil"
          description="Obrigatórios — não podem ser removidos."
        >
          <div className="space-y-2.5">
            {mandatory.map((item) => (
              <OutcomeToggleRow key={item.code} item={item} checked locked />
            ))}
          </div>
        </SectionCard>
      ) : null}

      <SectionCard
        title="Acompanhar no dia a dia"
        description="Marque os desfechos que devem aparecer no diário do cuidador."
        actions={
          <Badge variant="muted">
            {scheduled.filter((c) => selected.has(c.code)).length}/{scheduled.length}
          </Badge>
        }
      >
        {scheduled.length === 0 ? (
          <EmptyState>Nenhum desfecho periódico no catálogo.</EmptyState>
        ) : (
          <div className="space-y-2.5">
            {scheduled.map((item) => (
              <OutcomeToggleRow
                key={item.code}
                item={item}
                checked={selected.has(item.code)}
                onToggle={() => toggle(item.code)}
              />
            ))}
          </div>
        )}
      </SectionCard>

      {optionalAdhoc.length ? (
        <SectionCard
          title="Sob demanda (opcional)"
          description="Disponíveis quando o cuidador precisar registrar algo avulso."
        >
          <div className="space-y-2.5">
            {optionalAdhoc.map((item) => (
              <OutcomeToggleRow
                key={item.code}
                item={item}
                checked={selected.has(item.code)}
                onToggle={() => toggle(item.code)}
              />
            ))}
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
}

export default function PatientMonitorsPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);

  const catalogQuery = useQuery({
    queryKey: ["outcome-catalog"],
    queryFn: listOutcomeCatalog,
    enabled: !!session,
    staleTime: 5 * 60_000,
  });

  const monitorsQuery = useQuery({
    queryKey: ["outcome-monitors", patientId],
    queryFn: () => listOutcomeMonitors(patientId),
    enabled: !!session && !!patientId,
  });

  if (catalogQuery.isLoading || monitorsQuery.isLoading) {
    return <PageSkeleton variant="list" />;
  }

  if (catalogQuery.error) {
    return (
      <QueryErrorState
        message={friendlyError(catalogQuery.error)}
        onRetry={() => void catalogQuery.refetch()}
      />
    );
  }
  if (monitorsQuery.error) {
    return (
      <QueryErrorState
        message={friendlyError(monitorsQuery.error)}
        onRetry={() => void monitorsQuery.refetch()}
      />
    );
  }

  const catalog = catalogQuery.data ?? [];
  const existingMonitors = monitorsQuery.data ?? [];
  const initialActive = existingMonitors.filter((m) => m.active).map((m) => m.outcomeCode);

  return (
    <PatientMonitorsEditor
      key={`${patientId}-${monitorsQuery.dataUpdatedAt}`}
      patientId={patientId}
      catalog={catalog}
      existingMonitors={existingMonitors}
      initialActive={initialActive}
    />
  );
}
