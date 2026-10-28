"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";

import { Button, EmptyState, ErrorText, PageHeader } from "@/components/ui";
import { apiFetch, authErrorMessage } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";

type HistoryResponse = {
  items: Array<{
    cycleId: string;
    outcomeCode: string;
    outcomeName: string;
    uiColor?: string | null;
    cadence?: string | null;
    periodStart: string;
    periodEnd: string;
    fillStatus: string;
    late: boolean;
    savedAt?: string | null;
  }>;
};

export default function PatientHistoryPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);

  const query = useQuery({
    queryKey: ["patient-history", patientId],
    queryFn: () => apiFetch<HistoryResponse>(`/api/v1/patients/${patientId}/diary/history`),
    enabled: !!session && !!patientId,
  });

  const items = query.data?.items ?? [];

  return (
    <div>
      <PageHeader
        title="Histórico do diário"
        subtitle="Registros do cuidador em ordem recente."
        actions={
          <Link href={`/patients/${patientId}`}>
            <Button type="button" variant="secondary">
              Voltar à ficha
            </Button>
          </Link>
        }
      />
      <ErrorText>{query.error ? authErrorMessage(query.error) : null}</ErrorText>
      {query.isLoading ? (
        <p className="text-sm text-muted">Carregando histórico…</p>
      ) : !items.length ? (
        <EmptyState>Nenhum registro de diário ainda.</EmptyState>
      ) : (
        <ol className="space-y-3">
          {items.map((item) => (
            <li key={item.cycleId} className="rounded-2xl border border-line bg-card shadow-[var(--shadow-card)] p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-text-strong">
                  {item.outcomeName || item.outcomeCode || "Registro"}
                </p>
                <time className="text-xs text-muted">
                  {item.periodStart}
                  {item.periodEnd !== item.periodStart ? ` → ${item.periodEnd}` : ""}
                </time>
              </div>
              <p className="mt-2 text-sm text-muted">
                {item.fillStatus}
                {item.late ? " · atrasado" : ""}
                {item.savedAt ? ` · ${item.savedAt}` : ""}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
