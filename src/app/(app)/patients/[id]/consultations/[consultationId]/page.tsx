"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserRound } from "lucide-react";
import { useParams } from "next/navigation";
import { FormEvent, useState } from "react";

import { ConsultationMedsPanel } from "@/components/consultation-meds-panel";
import { ConsultationTrendStrip } from "@/components/consultation-trend-strip";
import { ManageConsultationActions } from "@/components/manage-consultation-actions";
import { PatientProfileModal } from "@/components/patient-profile-modal";
import { PageSkeleton, QueryErrorState } from "@/components/skeleton";
import { PrescriptionForm } from "@/components/prescription-form";
import { StartConsultationButton } from "@/components/start-consultation-button";
import { UnsavedLeaveGuard } from "@/components/unsaved-leave-guard";
import {
  Badge,
  Button,
  ErrorText,
  Field,
  FileDropzone,
  PageHeader,
  SectionCard,
} from "@/components/ui";
import { authErrorMessage } from "@/lib/api/client";
import {
  getInsights,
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
  type Consultation,
  type ConsultationStatus,
} from "@/lib/api/consultations";
import { getPatientAnalytics } from "@/lib/api/patients";
import { daysAgoKeyFortaleza, todayKeyFortaleza } from "@/lib/fortaleza-date";
import {
  draftFromMedication,
  draftToSaveBody,
  formatCourseLabel,
  formatDoseDisplay,
  scheduleModeLabel,
} from "@/lib/medication-schedule";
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
  const [profileOpen, setProfileOpen] = useState(false);
  const initial = consultationDraft(c);
  const [anamnesis, setAnamnesis] = useState(initial.anamnesis);
  const [recommendations, setRecommendations] = useState(initial.recommendations);
  const [clinicalNotes, setClinicalNotes] = useState(initial.clinicalNotes);
  const [title, setTitle] = useState(initial.title);
  const [savedSnapshot, setSavedSnapshot] = useState(initial);

  const editable = c.status === "IN_PROGRESS" || c.status === "SCHEDULED";
  const from30 = daysAgoKeyFortaleza(30);
  const to30 = todayKeyFortaleza();

  const insightsQuery = useQuery({
    queryKey: ["insights", patientId, from30, to30, "consult"],
    queryFn: () => getInsights(patientId, from30, to30),
    enabled: !!patientId,
  });
  const analyticsQuery = useQuery({
    queryKey: ["patient-analytics", patientId, from30, to30, "consult"],
    queryFn: () => getPatientAnalytics(patientId, { from: from30, to: to30 }),
    enabled: !!patientId,
  });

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
    mutationFn: async ({
      bodies,
      medicationId,
    }: {
      bodies: SaveMedicationBody[];
      medicationId?: string;
    }) => {
      for (const body of bodies) {
        await saveMedication(
          patientId,
          { ...body, consultationId },
          medicationId,
        );
      }
    },
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["consultation", patientId, consultationId] });
      await queryClient.invalidateQueries({ queryKey: ["medications", patientId] });
      await queryClient.invalidateQueries({ queryKey: ["prescription-history", patientId] });
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  const suspendMed = useMutation({
    mutationFn: async (medicationId: string) => {
      const med = allMeds.find((m) => m.id === medicationId);
      if (!med) throw new Error("Medicação não encontrada");
      const saveBody = draftToSaveBody(draftFromMedication(med));
      await saveMedication(
        patientId,
        { ...saveBody, active: false, consultationId },
        medicationId,
      );
    },
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["medications", patientId] });
      await queryClient.invalidateQueries({ queryKey: ["consultation", patientId, consultationId] });
      await queryClient.invalidateQueries({ queryKey: ["prescription-history", patientId] });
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
  const activeMeds = allMeds.filter((m) => m.active);
  const consultFiles: AttachmentMeta[] = attachments.filter((a) => a.entityId === consultationId);

  async function saveDraft(): Promise<boolean> {
    try {
      await save.mutateAsync();
      return true;
    } catch {
      return false;
    }
  }

  return (
    <div className="relative pb-20">
      <UnsavedLeaveGuard dirty={dirty} onSave={saveDraft} />
      <PatientProfileModal
        patientId={patientId}
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        initialPath=""
      />
      <button
        type="button"
        onClick={() => setProfileOpen(true)}
        className="fixed bottom-6 right-6 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary text-on-primary shadow-lg transition hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        aria-label="Abrir perfil do paciente"
        title="Perfil do paciente"
      >
        <UserRound size={22} strokeWidth={1.75} />
      </button>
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
            title="Anotações"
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
            title="Tendência rápida (30 dias)"
            description="Sinais objetivos para conduzir a consulta sem depender só do relato."
          >
            <ConsultationTrendStrip
              patientId={patientId}
              insights={insightsQuery.data}
              analytics={analyticsQuery.data}
              loading={insightsQuery.isLoading || analyticsQuery.isLoading}
            />
          </SectionCard>

          <SectionCard
            title="Medicações em uso"
            description="Altere dose, horários ou curso; suspenda se necessário. Novas prescrições abaixo."
          >
            <ConsultationMedsPanel
              patientId={patientId}
              consultationId={consultationId}
              activeMeds={activeMeds}
              editable={editable}
              pending={prescribe.isPending || suspendMed.isPending}
              onSave={async (body, medicationId) => {
                await prescribe.mutateAsync({ bodies: [body], medicationId });
              }}
              onSuspend={async (medicationId) => {
                await suspendMed.mutateAsync(medicationId);
              }}
            />
            {linkedMeds.length > 0 ? (
              <div className="mt-4 border-t border-line pt-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                  Vinculadas a esta consulta
                </p>
                <ul className="space-y-1.5 text-sm text-muted">
                  {linkedMeds.map((m) => (
                    <li key={`linked-${m.id}`}>
                      {m.name}
                      {formatDoseDisplay(m.dose, m.doseUnit)
                        ? ` · ${formatDoseDisplay(m.dose, m.doseUnit)}`
                        : ""}
                      {" · "}
                      {formatCourseLabel(m)}
                      {m.originConsultationId === consultationId
                        ? " · prescrita aqui"
                        : " · alterada aqui"}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {editable ? (
              <PrescriptionForm
                pending={prescribe.isPending}
                onSubmit={(bodies, medicationId) =>
                  prescribe.mutateAsync({ bodies, medicationId })
                }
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
