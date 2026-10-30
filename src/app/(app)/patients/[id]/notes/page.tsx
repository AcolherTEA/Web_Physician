"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { useParams } from "next/navigation";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { QueryErrorState, Skeleton } from "@/components/skeleton";
import { Button, EmptyState, ErrorText, PageHeader } from "@/components/ui";
import {
  createClinicalNote,
  deleteClinicalNote,
  listClinicalNotes,
  type ClinicalNote,
} from "@/lib/api/clinical";
import { authErrorMessage } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";

export default function ClinicalNotesPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClinicalNote | null>(null);

  const query = useQuery({
    queryKey: ["clinical-notes", patientId],
    queryFn: () => listClinicalNotes(patientId),
    enabled: !!session && !!patientId,
  });

  const create = useMutation({
    mutationFn: () => createClinicalNote(patientId, body.trim()),
    onSuccess: async () => {
      setBody("");
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["clinical-notes", patientId] });
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  const remove = useMutation({
    mutationFn: (noteId: string) => deleteClinicalNote(patientId, noteId),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["clinical-notes", patientId] });
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    create.mutate();
  }

  return (
    <div>
      <PageHeader title="Notas clínicas" subtitle="Observações do médico na ficha do paciente." />
      <ErrorText>{error}</ErrorText>

      <form
        className="mb-6 space-y-3 rounded-2xl border border-line bg-card p-5 shadow-[var(--shadow-card)]"
        onSubmit={onSubmit}
      >
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-text-strong">Nova nota</span>
          <textarea
            className="min-h-28 w-full rounded-xl border border-input-border bg-input-bg px-3 py-2.5 text-sm outline-none focus:border-primary"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
          />
        </label>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? "Salvando…" : "Registrar nota"}
        </Button>
      </form>

      {query.error ? (
        <QueryErrorState
          message={authErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : query.isLoading ? (
        <div className="space-y-3" role="status" aria-label="Carregando notas">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      ) : !(query.data?.length) ? (
        <EmptyState>Nenhuma nota ainda.</EmptyState>
      ) : (
        <ol className="space-y-3">
          {query.data.map((note) => (
            <li
              key={note.id}
              className="rounded-2xl border border-line bg-card p-4 shadow-[var(--shadow-card)]"
            >
              <div className="flex justify-between gap-3">
                <div>
                  <p className="text-xs text-muted">
                    {note.authorName || "Médico"} · {note.createdAt}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-text">{note.body}</p>
                </div>
                <Button type="button" variant="danger" onClick={() => setDeleteTarget(note)}>
                  Excluir
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Excluir nota?"
        description="Esta nota clínica será removida da ficha do paciente."
        confirmLabel="Excluir"
        cancelLabel="Manter"
        danger
        busy={remove.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) remove.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
