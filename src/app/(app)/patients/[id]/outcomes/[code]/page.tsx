"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";

import { Button, EmptyState, ErrorText, PageHeader } from "@/components/ui";
import { getOutcomeContinuity, listDiaryHistory } from "@/lib/api/clinical";
import { authErrorMessage } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";

export default function OutcomeDetailPage() {
  const params = useParams<{ id: string; code: string }>();
  const patientId = params.id;
  const code = decodeURIComponent(params.code);
  const session = useAuthStore((s) => s.session);

  const continuity = useQuery({
    queryKey: ["continuity", patientId, code],
    queryFn: () => getOutcomeContinuity(patientId, code),
    enabled: !!session && !!patientId && !!code,
  });
  const history = useQuery({
    queryKey: ["history-outcome", patientId, code],
    queryFn: () => listDiaryHistory(patientId, code),
    enabled: !!session && !!patientId && !!code,
  });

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
      <ErrorText>{continuity.error ? authErrorMessage(continuity.error) : null}</ErrorText>

      <section className="mb-6">
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">Continuidade</h2>
        {continuity.isLoading ? (
          <p className="text-sm text-muted">Carregando…</p>
        ) : !(continuity.data?.slots.length) ? (
          <EmptyState>Sem slots no intervalo.</EmptyState>
        ) : (
          <div className="flex flex-wrap gap-2">
            {continuity.data.slots.map((slot) => (
              <div
                key={`${slot.periodStart}-${slot.cycleId ?? "x"}`}
                className={`min-w-[120px] rounded-xl border px-3 py-2 text-xs ${
                  slot.late
                    ? "border-danger/40 bg-danger/10 text-danger"
                    : slot.fillStatus === "COMPLETE"
                      ? "border-success/40 bg-success/10 text-primary-dark"
                      : "border-line bg-soft text-muted"
                }`}
              >
                <p className="font-semibold">{slot.periodStart}</p>
                <p>
                  {slot.fillStatus}
                  {slot.late ? " · atrasado" : ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">
          Histórico filtrado
        </h2>
        {history.isLoading ? (
          <p className="text-sm text-muted">Carregando…</p>
        ) : !(history.data?.items.length) ? (
          <EmptyState>Sem registros deste desfecho.</EmptyState>
        ) : (
          <ol className="space-y-3">
            {history.data.items.map((item) => (
              <li key={item.cycleId} className="rounded-2xl border border-line bg-card shadow-[var(--shadow-card)] p-4">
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
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
