"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import { QueryErrorState, Skeleton } from "@/components/skeleton";
import { Button, EmptyState, PageHeader } from "@/components/ui";
import { downloadAttachment, listAttachments } from "@/lib/api/clinical";
import { authErrorMessage } from "@/lib/api/client";
import { attachmentTypeLabel } from "@/lib/clinical-labels";
import { useAuthStore } from "@/stores/auth-store";

export default function AttachmentsPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);

  const query = useQuery({
    queryKey: ["attachments", patientId],
    queryFn: () => listAttachments(patientId),
    enabled: !!session && !!patientId,
  });

  return (
    <div>
      <PageHeader title="Anexos" subtitle="Arquivos enviados pelo cuidador (leitura)." />
      {query.error ? (
        <QueryErrorState
          message={authErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : query.isLoading ? (
        <div role="status" aria-label="Carregando anexos">
          <Skeleton className="h-48 w-full rounded-2xl" />
        </div>
      ) : !(query.data?.length) ? (
        <EmptyState>Nenhum anexo.</EmptyState>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-[var(--shadow-card)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-soft text-xs uppercase text-muted">
              <tr>
                <th className="px-4 py-3">Arquivo</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Tamanho</th>
                <th className="px-4 py-3">Ação</th>
              </tr>
            </thead>
            <tbody>
              {query.data.map((f) => (
                <tr key={f.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-medium">{f.originalName}</td>
                  <td className="px-4 py-3 text-muted">
                    {attachmentTypeLabel(f.entityType, f.contentType)}
                  </td>
                  <td className="px-4 py-3 text-muted">{Math.round(f.sizeBytes / 1024)} KB</td>
                  <td className="px-4 py-3">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void downloadAttachment(patientId, f.id, f.originalName)}
                    >
                      Baixar
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
