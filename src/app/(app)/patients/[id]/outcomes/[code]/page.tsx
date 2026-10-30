"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { DiaryCycleDetailModal } from "@/components/diary-cycle-detail-modal";
import { QueryErrorState, Skeleton } from "@/components/skeleton";
import { Button, EmptyState, PageHeader } from "@/components/ui";
import {
  getOutcomeContinuity,
  listDiaryHistory,
  type DiaryHistoryItem,
} from "@/lib/api/clinical";
import { authErrorMessage } from "@/lib/api/client";
import { MAX_PAGE_SIZE, pageContent } from "@/lib/api/pagination";
import { diaryFillLabelWithLate } from "@/lib/display-status";
import { useAuthStore } from "@/stores/auth-store";

export default function OutcomeDetailPage() {
  const params = useParams<{ id: string; code: string }>();
  const patientId = params.id;
  const code = decodeURIComponent(params.code);
  const session = useAuthStore((s) => s.session);
  const [selectedCycle, setSelectedCycle] = useState<DiaryHistoryItem | null>(null);

  const continuity = useQuery({
    queryKey: ["continuity", patientId, code],
    queryFn: () => getOutcomeContinuity(patientId, code),
    enabled: !!session && !!patientId && !!code,
  });
  const history = useQuery({
    queryKey: ["history-outcome", patientId, code],
    queryFn: () =>
      listDiaryHistory(patientId, code, undefined, undefined, { size: MAX_PAGE_SIZE }),
    enabled: !!session && !!patientId && !!code,
  });

  const historyItems = pageContent(history.data);

  return (
    <div>
      <PageHeader
        title={continuity.data?.outcomeName || code}
        subtitle="Continuidade e histórico deste desfecho"
        actions={
          <Link href={`/patients/${patientId}/outcomes`}>
            <Button type="button" variant="secondary">
              Todos os desfechos
            </Button>
          </Link>
        }
      />
      {continuity.error ? (
        <QueryErrorState
          message={authErrorMessage(continuity.error)}
          onRetry={() => void continuity.refetch()}
        />
      ) : null}

      <section className="mb-6">
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">Continuidade</h2>
        {continuity.isLoading ? (
          <div className="flex flex-wrap gap-2" role="status" aria-label="Carregando continuidade">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-16 min-w-[120px] flex-1 rounded-xl sm:flex-none" />
            ))}
          </div>
        ) : !(continuity.data?.slots.length) ? (
          <EmptyState>Sem slots no intervalo.</EmptyState>
        ) : (
          <div className="flex flex-wrap gap-2">
            {continuity.data.slots.map((slot) => {
              const match = historyItems.find((i) => i.cycleId === slot.cycleId);
              const clickable = Boolean(slot.cycleId && match);
              const className = `min-w-[120px] rounded-xl border px-3 py-2 text-left text-xs transition ${
                slot.late
                  ? "border-amber/40 bg-amber-soft text-amber"
                  : slot.fillStatus === "COMPLETE"
                    ? "border-success/40 bg-success/10 text-primary-dark"
                    : slot.fillStatus === "PARTIAL"
                      ? "border-amber/40 bg-amber-soft/60 text-amber"
                      : "border-line bg-soft text-muted"
              } ${clickable ? "hover:ring-2 hover:ring-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40" : ""}`;
              const body = (
                <>
                  <p className="font-semibold">{slot.periodStart}</p>
                  <p>{diaryFillLabelWithLate(slot.fillStatus, slot.late)}</p>
                </>
              );
              return clickable ? (
                <button
                  key={`${slot.periodStart}-${slot.cycleId ?? "x"}`}
                  type="button"
                  className={className}
                  onClick={() => setSelectedCycle(match!)}
                >
                  {body}
                </button>
              ) : (
                <div key={`${slot.periodStart}-${slot.cycleId ?? "x"}`} className={className}>
                  {body}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">
          Histórico filtrado
        </h2>
        {history.isLoading ? (
          <div className="space-y-3" role="status" aria-label="Carregando histórico">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-2xl" />
            ))}
          </div>
        ) : !historyItems.length ? (
          <EmptyState>Sem registros deste desfecho.</EmptyState>
        ) : (
          <ol className="space-y-3">
            {historyItems.map((item) => (
              <li key={item.cycleId}>
                <button
                  type="button"
                  onClick={() => setSelectedCycle(item)}
                  className="flex w-full items-start gap-3 rounded-2xl border border-line bg-card p-4 text-left shadow-[var(--shadow-card)] transition hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  aria-label={`Abrir detalhes de ${item.outcomeName} em ${item.periodStart}`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-2">
                      <p className="font-semibold text-text-strong">{item.outcomeName}</p>
                      <time className="text-xs text-muted">
                        {item.periodStart}
                        {item.periodEnd !== item.periodStart ? ` → ${item.periodEnd}` : ""}
                      </time>
                    </div>
                    <p className="mt-1 text-sm text-muted">
                      {item.fillStatus}
                      {item.late ? " · atrasado" : ""}
                    </p>
                  </div>
                  <ChevronRight size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      <DiaryCycleDetailModal
        patientId={patientId}
        item={selectedCycle}
        open={!!selectedCycle}
        onClose={() => setSelectedCycle(null)}
      />
    </div>
  );
}
