"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";

import { QueryErrorState, SkeletonCard } from "@/components/skeleton";
import { EmptyState, PageHeader } from "@/components/ui";
import { getInsights, listOutcomeCatalog } from "@/lib/api/clinical";
import { authErrorMessage } from "@/lib/api/client";
import { daysAgoKeyFortaleza, todayKeyFortaleza } from "@/lib/fortaleza-date";
import { useAuthStore } from "@/stores/auth-store";

/** Mesmo default das Análises (últimos 30 dias). */
const INSIGHTS_FROM = () => daysAgoKeyFortaleza(30);
const INSIGHTS_TO = () => todayKeyFortaleza();

export default function OutcomesIndexPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);
  const from = INSIGHTS_FROM();
  const to = INSIGHTS_TO();

  const insights = useQuery({
    queryKey: ["insights", patientId, from, to],
    queryFn: () => getInsights(patientId, from, to),
    enabled: !!session && !!patientId,
  });
  const catalog = useQuery({
    queryKey: ["outcome-catalog"],
    queryFn: listOutcomeCatalog,
    enabled: !!session,
  });

  const fromInsights = insights.data?.byOutcome ?? [];
  const codes = new Map<string, string>();
  for (const o of catalog.data ?? []) codes.set(o.code, o.name);
  for (const o of fromInsights) codes.set(o.outcomeCode, o.outcomeName);

  return (
    <div>
      <PageHeader
        title="Desfechos"
        subtitle="Abra um desfecho para ver a continuidade ciclo a ciclo. Contagens dos últimos 30 dias."
      />
      {insights.error ? (
        <QueryErrorState
          message={authErrorMessage(insights.error)}
          onRetry={() => void insights.refetch()}
        />
      ) : insights.isLoading ? (
        <div
          className="grid gap-3 sm:grid-cols-2"
          role="status"
          aria-label="Carregando desfechos"
        >
          {Array.from({ length: 4 }, (_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : codes.size === 0 ? (
        <EmptyState>Nenhum desfecho com registros ainda.</EmptyState>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {[...codes.entries()].map(([code, name]) => {
            const stat = fromInsights.find((o) => o.outcomeCode === code);
            return (
              <Link
                key={code}
                href={`/patients/${patientId}/outcomes/${encodeURIComponent(code)}`}
                className="rounded-2xl border border-line bg-card shadow-[var(--shadow-card)] p-4 transition hover:border-primary"
              >
                <p className="font-semibold text-text-strong">{name}</p>
                <p className="font-mono text-xs text-muted">{code}</p>
                {stat ? (
                  <p className="mt-2 text-sm text-muted">
                    {stat.completeCount} completos · {stat.partialCount} parciais · {stat.lateCount}{" "}
                    atrasados
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-muted">Sem ciclos no período recente</p>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
