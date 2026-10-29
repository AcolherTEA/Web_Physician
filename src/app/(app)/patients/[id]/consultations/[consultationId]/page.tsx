"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

import { ManageConsultationActions } from "@/components/manage-consultation-actions";
import { PrescriptionForm } from "@/components/prescription-form";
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
  startConsultation,
  updateConsultation,
  uploadConsultationAttachment,
  type ConsultationStatus,
} from "@/lib/api/consultations";
import { scheduleModeLabel } from "@/lib/medication-schedule";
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

export default function ConsultationDetailPage() {
  const params = useParams<{ id: string; consultationId: string }>();
  const patientId = params.id;
  const consultationId = params.consultationId;
  const session = useAuthStore((s) => s.session);
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const [anamnesis, setAnamnesis] = useState("");
  const [recommendations, setRecommendations] = useState("");
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [title, setTitle] = useState("");
  const savedSnapshot = useRef({ title: "", anamnesis: "", recommendations: "", clinicalNotes: "" });
  const hydrated = useRef(false);
  const [saveEpoch, setSaveEpoch] = useState(0);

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

  useEffect(() => {
    hydrated.current = false;
  }, [consultationId]);

  useEffect(() => {
    const c = consult.data;
    if (!c || hydrated.current) return;
    const next = {
      title: c.title ?? "",
      anamnesis: c.anamnesis ?? "",
      recommendations: c.recommendations ?? "",
      clinicalNotes: c.clinicalNotes ?? "",
    };
    setTitle(next.title);
    setAnamnesis(next.anamnesis);
    setRecommendations(next.recommendations);
    setClinicalNotes(next.clinicalNotes);
    savedSnapshot.current = next;
    hydrated.current = true;
  }, [consult.data]);

  const editable =
    consult.data?.status === "IN_PROGRESS" || consult.data?.status === "SCHEDULED";

  const dirty = useMemo(() => {
    if (!editable || !hydrated.current) return false;
    const s = savedSnapshot.current;
    return (
      title !== s.title ||
      anamnesis !== s.anamnesis ||
      recommendations !== s.recommendations ||
      clinicalNotes !== s.clinicalNotes
    );
  }, [editable, title, anamnesis, recommendations, clinicalNotes, saveEpoch]);

  function markSaved() {
    savedSnapshot.current = { title, anamnesis, recommendations, clinicalNotes };
    setSaveEpoch((n) => n + 1);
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

  const reopen = useMutation({
    mutationFn: () => reopenConsultation(patientId, consultationId),
    onSuccess: async () => {
      setError(null);
      hydrated.current = false;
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

  const c = consult.data;
  const linkedMeds: Medication[] =
    c?.prescriptions?.length
      ? c.prescriptions
      : (allMeds.data ?? []).filter(
          (m) =>
            m.originConsultationId === consultationId || m.lastConsultationId === consultationId,
        );
  const consultFiles: AttachmentMeta[] = (attachments.data ?? []).filter(
    (a) => a.entityId === consultationId,
  );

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
            : "Carregando…"
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {c?.status === "SCHEDULED" ? (
              <Button type="button" onClick={() => start.mutate()} disabled={start.isPending}>
                Iniciar consulta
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
            {editable ? (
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
      <ErrorText>{consult.error ? authErrorMessage(consult.error) : null}</ErrorText>

      {consult.isLoading || !c ? (
        <p className="text-sm text-muted">Carregando consulta…</p>
      ) : (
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
                {linkedMeds.map((m) => (
                  <li
                    key={m.id}
                    className="rounded-xl border border-line bg-soft/50 px-3 py-2 text-sm"
                  >
                    <p className="font-semibold text-text-strong">
                      {m.name}
                      {m.dose ? <span className="font-normal text-muted"> · {m.dose}</span> : null}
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
                ))}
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
              <Button
                type="button"
                variant="accent"
                onClick={() => complete.mutate()}
                disabled={complete.isPending}
              >
                Salvar e concluir
              </Button>
            </div>
          ) : null}
        </form>
      )}
    </div>
  );
}
