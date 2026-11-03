"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { FormEvent, useState } from "react";

import { ManageConsultationActions } from "@/components/manage-consultation-actions";
import { PageSkeleton, QueryErrorState } from "@/components/skeleton";
import { PrescriptionForm } from "@/components/prescription-form";
import { StartConsultationButton } from "@/components/start-consultation-button";
import { UnsavedLeaveGuard } from "@/components/unsaved-leave-guard";
import {
  Badge,
  Button,
  EmptyState,
  ErrorText,
  Field,
  FileDropzone,
  PageHeader,
  SectionCard,
} from "@/components/ui";
import { authErrorMessage } from "@/lib/api/client";
import {
  listAttachments,
  listMedications,
  saveMedication,
  type AttachmentMeta,
  type Medication,
  type SaveMedicationBody,
} from "@/lib/api/clinical";
import {
  completeConsultation,
  getConsultation,
  reopenConsultation,
  revertStartConsultation,
  startConsultation,
  updateConsultation,
  uploadConsultationAttachment,
  type Consultation,
  type ConsultationStatus,
} from "@/lib/api/consultations";
import { formatDoseDisplay, scheduleModeLabel } from "@/lib/medication-schedule";
import { useAuthStore } from "@/stores/auth-store";

function statusLabel(status: ConsultationStatus) {
  switch (status) {
    case "SCHEDULED":
      return "Agendada";
    case "IN_PROGRESS":
      return "Em andamento";
    case "COMPLETED":
      return "Concluída";
    case "CANCELLED":
      return "Cancelada";
    default:
      return status;
  }
}

function statusVariant(status: ConsultationStatus): "pending" | "success" | "muted" | "default" {
  switch (status) {
    case "SCHEDULED":
      return "pending";
    case "IN_PROGRESS":
      return "default";
    case "COMPLETED":
      return "success";
    default:
      return "muted";
  }
}

function consultationDraft(c: Consultation) {
  return {
    title: c.title ?? "",
    anamnesis: c.anamnesis ?? "",
    recommendations: c.recommendations ?? "",
    clinicalNotes: c.clinicalNotes ?? "",
  };
}

function ConsultationDetailEditor({
  c,
  patientId,
  consultationId,
  attachments,
  allMeds,
}: {
  c: Consultation;
  patientId: string;
  consultationId: string;
  attachments: AttachmentMeta[];
  allMeds: Medication[];
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const initial = consultationDraft(c);
  const [anamnesis, setAnamnesis] = useState(initial.anamnesis);
  const [recommendations, setRecommendations] = useState(initial.recommendations);
  const [clinicalNotes, setClinicalNotes] = useState(initial.clinicalNotes);
  const [title, setTitle] = useState(initial.title);
  const [savedSnapshot, setSavedSnapshot] = useState(initial);

  const editable = c.status === "IN_PROGRESS" || c.status === "SCHEDULED";

  const dirty =
    editable &&
    (title !== savedSnapshot.title ||
      anamnesis !== savedSnapshot.anamnesis ||
      recommendations !== savedSnapshot.recommendations ||
      clinicalNotes !== savedSnapshot.clinicalNotes);

  function markSaved() {
    setSavedSnapshot({ title, anamnesis, recommendations, clinicalNotes });
  }

  const save = useMutation({
    mutationFn: () =>
      updateConsultation(patientId, consultationId, {
        title: title.trim() || undefined,
        anamnesis,
        recommendations,
        clinicalNotes,
      }),
    onSuccess: async () => {
      setError(null);
      markSaved();
      await queryClient.invalidateQueries({ queryKey: ["consultation", patientId, consultationId] });
      await queryClient.invalidateQueries({ queryKey: ["consultations", patientId] });
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  const start = useMutation({
    mutationFn: () => startConsultation(patientId, consultationId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["consultation", patientId, consultationId] }),
    onError: (err) => setError(authErrorMessage(err)),
  });

  const complete = useMutation({
    mutationFn: async () => {
      if (editable) {
        await updateConsultation(patientId, consultationId, {
          title: title.trim() || undefined,
          anamnesis,
          recommendations,
          clinicalNotes,
        });
      }
      return completeConsultation(patientId, consultationId);
    },
    onSuccess: async () => {
      markSaved();
      await queryClient.invalidateQueries({ queryKey: ["consultation", patientId, consultationId] });
      await queryClient.invalidateQueries({ queryKey: ["consultations", patientId] });
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  const revertStart = useMutation({
    mutationFn: () => revertStartConsultation(patientId, consultationId),
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["consultation", patientId, consultationId] });
      await queryClient.invalidateQueries({ queryKey: ["consultations", patientId] });
      await queryClient.invalidateQueries({ queryKey: ["my-consultations"] });
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  const reopen = useMutation({
    mutationFn: () => reopenConsultation(patientId, consultationId),
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["consultation", patientId, consultationId] });
      await queryClient.invalidateQueries({ queryKey: ["consultations", patientId] });
      await queryClient.invalidateQueries({ queryKey: ["my-consultations"] });
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  const prescribe = useMutation({
    mutationFn: async (bodies: SaveMedicationBody[]) => {
      for (const body of bodies) {
        await saveMedication(patientId, { ...body, consultationId });
      }
    },
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["consultation", patientId, consultationId] });
      await queryClient.invalidateQueries({ queryKey: ["medications", patientId] });
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  const upload = useMutation({
    mutationFn: (file: File) => uploadConsultationAttachment(patientId, consultationId, file),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ["consultation-attachments", patientId, consultationId],
      }),
    onError: (err) => setError(err instanceof Error ? err.message : authErrorMessage(err)),
  });

  function onSave(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  const linkedMeds: Medication[] =
    c.prescriptions?.length
      ? c.prescriptions
      : allMeds.filter(
          (m) =>
            m.originConsultationId === consultationId || m.lastConsultationId === consultationId,
        );
  const consultFiles: AttachmentMeta[] = attachments.filter((a) => a.entityId === consultationId);
  const canRevertStart =
    c.status === "IN_PROGRESS" &&
    !dirty &&
    !c.anamnesis &&
    !c.recommendations &&
    !c.clinicalNotes &&
    linkedMeds.length === 0 &&
    consultFiles.length === 0;

  async function saveDraft(): Promise<boolean> {
    try {
      await save.mutateAsync();
      return true;
    } catch {
      return false;
    }
  }

  return (
    <div>
      <UnsavedLeaveGuard dirty={dirty} onSave={saveDraft} />
      <PageHeader
        title={c?.title?.trim() || "Consulta"}
        display
        subtitle={
          c
            ? `${statusLabel(c.status)}${dirty ? " · alterações não salvas" : ""}`
            : undefined
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {c?.status === "SCHEDULED" ? (
              <StartConsultationButton
                scheduledAt={c.scheduledAt}
                onStart={() => start.mutate()}
                busy={start.isPending}
                label="Iniciar consulta"
              />
            ) : null}
            {canRevertStart ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => revertStart.mutate()}
                disabled={revertStart.isPending}
              >
                {revertStart.isPending ? "Desfazendo…" : "Desfazer início"}
              </Button>
            ) : null}
            {c?.status === "COMPLETED" ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => reopen.mutate()}
                disabled={reopen.isPending}
              >
                {reopen.isPending ? "Reabrindo…" : "Editar consulta"}
              </Button>
            ) : null}
            {c?.status === "IN_PROGRESS" ? (
              <Button
                type="button"
                variant="accent"
                onClick={() => complete.mutate()}
                disabled={complete.isPending}
              >
                Concluir
              </Button>
            ) : null}
          </div>
        }
      />

      {c ? (
        <div className="mb-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <Badge variant={statusVariant(c.status)}>{statusLabel(c.status)}</Badge>
            {c.scheduledAt ? (
              <span>
                Agendada: {new Date(c.scheduledAt).toLocaleString("pt-BR")}
                {c.scheduledEndAt
                  ? ` – ${new Date(c.scheduledEndAt).toLocaleTimeString("pt-BR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}`
                  : ""}
              </span>
            ) : null}
            {c.physicianName ? <span>· {c.physicianName}</span> : null}
          </div>
          {c.careSite ? (
            <p className="text-sm text-muted">
              Local:{" "}
              {[
                c.careSite.organizationName,
                c.careSite.name,
                c.careSite.addressLine,
                [c.careSite.city, c.careSite.state].filter(Boolean).join("/"),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}
          <ManageConsultationActions consultation={c} patientId={patientId} />
        </div>
      ) : null}

      <ErrorText>{error}</ErrorText>

      <form className="space-y-5" onSubmit={onSave}>
          <SectionCard title="Identificação">
            <Field
              label="Título"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={!editable}
            />
          </SectionCard>

          <SectionCard
            title="Anamnese"
            description="Cole texto clínico ou anexe arquivo (PDF/imagem)."
          >
            <textarea
              className="min-h-40 w-full rounded-2xl border border-input-border bg-input-bg px-3 py-2.5 text-sm text-text outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
              value={anamnesis}
              onChange={(e) => setAnamnesis(e.target.value)}
              disabled={!editable}
              placeholder="História clínica, queixa, exame físico…"
            />
            {editable ? (
              <div className="mt-3">
                <FileDropzone
                  accept=".pdf,.png,.jpg,.jpeg,.txt,.doc,.docx"
                  pending={upload.isPending}
                  hint="PDF, imagem ou documento · um arquivo por vez"
                  onFile={(file) => upload.mutate(file)}
                />
              </div>
            ) : null}
            {consultFiles.length > 0 ? (
              <ul className="mt-3 space-y-1.5 text-sm">
                {consultFiles.map((f) => (
                  <li
                    key={f.id}
                    className="rounded-xl border border-line bg-soft/50 px-3 py-2 text-text-strong"
                  >
                    {f.originalName}
                  </li>
                ))}
              </ul>
            ) : null}
          </SectionCard>

          <SectionCard
            title="Prescrições nesta consulta"
            description="Vários medicamentos, com os mesmos modos de frequência do app do cuidador."
          >
            {linkedMeds.length === 0 ? (
              <EmptyState>Nenhuma medicação vinculada ainda.</EmptyState>
            ) : (
              <ul className="mb-4 space-y-2">
                {linkedMeds.map((m) => {
                  const doseLabel = formatDoseDisplay(m.dose, m.doseUnit);
                  return (
                  <li
                    key={m.id}
                    className="rounded-xl border border-line bg-soft/50 px-3 py-2 text-sm"
                  >
                    <p className="font-semibold text-text-strong">
                      {m.name}
                      {doseLabel ? (
                        <span className="font-normal text-muted">
                          {" "}
                          · {doseLabel}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-muted">
                      {scheduleModeLabel(m.scheduleMode)}
                      {m.times?.length ? ` · ${m.times.map((t) => t.slice(0, 5)).join(", ")}` : ""}
                      {m.intervalHours ? ` · a cada ${m.intervalHours}h` : ""}
                      {" · "}
                      {m.active ? "Ativa" : "Inativa"}
                      {m.originConsultationId === consultationId
                        ? " · prescrita aqui"
                        : " · alterada aqui"}
                    </p>
                  </li>
                  );
                })}
              </ul>
            )}
            {editable ? (
              <PrescriptionForm
                pending={prescribe.isPending}
                onSubmit={(bodies) => prescribe.mutateAsync(bodies)}
              />
            ) : null}
          </SectionCard>

          <SectionCard title="Recomendações médicas">
            <textarea
              className="min-h-28 w-full rounded-2xl border border-input-border bg-input-bg px-3 py-2.5 text-sm text-text outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
              value={recommendations}
              onChange={(e) => setRecommendations(e.target.value)}
              disabled={!editable}
              placeholder="Orientações para a família / cuidador…"
            />
          </SectionCard>

          <SectionCard title="Outras notas da consulta">
            <textarea
              className="min-h-24 w-full rounded-2xl border border-input-border bg-input-bg px-3 py-2.5 text-sm text-text outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
              value={clinicalNotes}
              onChange={(e) => setClinicalNotes(e.target.value)}
              disabled={!editable}
              placeholder="Observações adicionais…"
            />
          </SectionCard>

          {editable ? (
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={save.isPending}>
                Salvar rascunho
              </Button>
              {c.status === "IN_PROGRESS" ? (
                <Button
                  type="button"
                  variant="accent"
                  onClick={() => complete.mutate()}
                  disabled={complete.isPending}
                >
                  Salvar e concluir
                </Button>
              ) : null}
            </div>
          ) : null}
        </form>
    </div>
  );
}

export default function ConsultationDetailPage() {
  const params = useParams<{ id: string; consultationId: string }>();
  const patientId = params.id;
  const consultationId = params.consultationId;
  const session = useAuthStore((s) => s.session);

  const consult = useQuery({
    queryKey: ["consultation", patientId, consultationId],
    queryFn: () => getConsultation(patientId, consultationId),
    enabled: !!session && !!patientId && !!consultationId,
  });

  const attachments = useQuery({
    queryKey: ["consultation-attachments", patientId, consultationId],
    queryFn: () => listAttachments(patientId, "CONSULTATION"),
    enabled: !!session && !!patientId,
  });

  const allMeds = useQuery({
    queryKey: ["medications", patientId],
    queryFn: () => listMedications(patientId),
    enabled: !!session && !!patientId,
  });

  const c = consult.data;
  const editorKey = `${consultationId}-${consult.dataUpdatedAt ?? "loading"}`;

  if (consult.error) {
    return (
      <QueryErrorState
        message={authErrorMessage(consult.error)}
        onRetry={() => void consult.refetch()}
      />
    );
  }

  if (consult.isLoading || !c) {
    return <PageSkeleton variant="form" />;
  }

  return (
    <ConsultationDetailEditor
      key={editorKey}
      c={c}
      patientId={patientId}
      consultationId={consultationId}
      attachments={attachments.data ?? []}
      allMeds={allMeds.data ?? []}
    />
  );
}
