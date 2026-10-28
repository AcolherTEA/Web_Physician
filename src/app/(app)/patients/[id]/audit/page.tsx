"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import { EmptyState, ErrorText, PageHeader } from "@/components/ui";
import { listAudit } from "@/lib/api/clinical";
import { authErrorMessage } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";

export default function AuditPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);

  const query = useQuery({
    queryKey: ["audit", patientId],
    queryFn: () => listAudit(patientId),
    enabled: !!session && !!patientId,
  });

  return (
    <div>
      <PageHeader title="Auditoria" subtitle="Trilha de eventos clínicos e administrativos." />
      <ErrorText>{query.error ? authErrorMessage(query.error) : null}</ErrorText>
      {query.isLoading ? (
        <p className="text-sm text-muted">Carregando…</p>
      ) : !(query.data?.length) ? (
        <EmptyState>Sem eventos de auditoria.</EmptyState>
      ) : (
        <ol className="space-y-2">
          {query.data.map((ev) => (
            <li key={ev.id} className="rounded-2xl border border-line bg-card px-4 py-3 text-sm shadow-[var(--shadow-card)]">
              <div className="flex flex-wrap justify-between gap-2">
                <p className="font-semibold text-text-strong">
                  {ev.action} · {ev.entityType}
                </p>
                <time className="text-xs text-muted">{ev.occurredAt}</time>
              </div>
              {ev.summary ? <p className="mt-1 text-muted">{ev.summary}</p> : null}
              {ev.actorRole ? <p className="mt-1 text-xs text-muted">Papel: {ev.actorRole}</p> : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
