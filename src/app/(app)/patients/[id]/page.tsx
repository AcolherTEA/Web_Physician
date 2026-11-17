"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useMemo, useState } from "react";

import {
  EditPatientButton,
  EditPatientModal,
} from "@/components/edit-patient-modal";
import { PatientSummary } from "@/components/patient-summary";
import { PageSkeleton, QueryErrorState, Skeleton } from "@/components/skeleton";
import { useToast } from "@/components/toast";
import { Badge, Button, EmptyState, Field, SectionCard } from "@/components/ui";
import { apiFetchRaw, friendlyError } from "@/lib/api/client";
import { listConsultations } from "@/lib/api/consultations";
import { MAX_PAGE_SIZE, pageContent } from "@/lib/api/pagination";
import {
  createCaregiverInvite,
  getPatient,
  listCaregiverInvites,
  resendCaregiverInvite,
} from "@/lib/api/patients";
import { useAuthStore } from "@/stores/auth-store";

const PLACEHOLDERS = new Set(["a definir", "pendente", "a_definir", "00000000000"]);

function sexLabel(sex?: string | null) {
  if (!sex) return "—";
  const s = sex.toUpperCase();
  if (s === "M" || s === "MALE" || s === "MASCULINO") return "Masculino";
  if (s === "F" || s === "FEMALE" || s === "FEMININO") return "Feminino";
  if (s === "INTERSEX") return "Intersexo";
  if (s === "NOT_INFORMED" || s === "UNKNOWN") return "Não informado";
  return sex;
}

function displayOrDash(value?: string | null) {
  if (!value?.trim()) return "—";
  if (PLACEHOLDERS.has(value.trim().toLowerCase())) return "—";
  return value.trim();
}

export default function PatientDetailPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);
  const qc = useQueryClient();
  const toast = useToast();
  const [inviteEmail, setInviteEmail] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [pdfPending, setPdfPending] = useState(false);

  const query = useQuery({
    queryKey: ["patient", patientId],
    queryFn: () => getPatient(patientId),
    enabled: !!session && !!patientId,
  });

  const invitesQuery = useQuery({
    queryKey: ["patient-invites", patientId],
    queryFn: () => listCaregiverInvites(patientId),
    enabled: !!session && !!patientId,
  });

  const consultationsQuery = useQuery({
    queryKey: ["consultations", patientId],
    queryFn: () => listConsultations(patientId, { size: MAX_PAGE_SIZE }),
    enabled: !!session && !!patientId,
  });

  const inProgress = useMemo(
    () => pageContent(consultationsQuery.data).find((c) => c.status === "IN_PROGRESS"),
    [consultationsQuery.data],
  );

  const inviteMut = useMutation({
    mutationFn: () =>
      createCaregiverInvite(patientId, { email: inviteEmail.trim().toLowerCase() }),
    onSuccess: async () => {
      toast.success("Convite enviado ou cuidador vinculado.");
      setInviteEmail("");
      await Promise.all([
        query.refetch(),
        qc.invalidateQueries({ queryKey: ["patient-invites", patientId] }),
      ]);
    },
    onError: (err) => toast.error(friendlyError(err)),
  });

  const resendMut = useMutation({
    mutationFn: (inviteId: string) => resendCaregiverInvite(patientId, inviteId),
    onSuccess: async () => {
      toast.success("Convite reenviado.");
      await qc.invalidateQueries({ queryKey: ["patient-invites", patientId] });
    },
    onError: (err) => toast.error(friendlyError(err)),
  });

  async function onInvite(e: FormEvent) {
    e.preventDefault();
    inviteMut.mutate();
  }

  if (query.isLoading) return <PageSkeleton variant="ficha" />;
  if (query.error) {
    return (
      <QueryErrorState
        message={friendlyError(query.error)}
        onRetry={() => void query.refetch()}
      />
    );
  }
  const patient = query.data;
  if (!patient) return <EmptyState>Paciente não encontrado.</EmptyState>;

  const pendingInvites = (invitesQuery.data ?? []).filter((i) => i.status === "PENDING");

  return (
    <div className="space-y-5">
      {inProgress ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.25rem] border border-primary/25 bg-primary-soft/70 px-5 py-4 shadow-[var(--shadow-soft)]">
          <div>
            <p className="text-sm font-semibold text-primary-dark">Em andamento</p>
            <p className="mt-0.5 text-sm text-text">
              Consulta iniciada
              {inProgress.startedAt
                ? ` às ${new Date(inProgress.startedAt).toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}`
                : ""}
            </p>
          </div>
          <Link href={`/patients/${patientId}/consultations/${inProgress.id}`}>
            <Button type="button">Continuar</Button>
          </Link>
        </div>
      ) : null}

      <PatientSummary patient={patient} />

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={pdfPending}
          onClick={() => {
            setPdfPending(true);
            void apiFetchRaw(`/api/v1/patients/${patientId}/report.pdf`)
              .then(async (res) => {
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `relatorio-${patient.fullName?.split(/\s+/)[0] ?? "paciente"}.pdf`;
                a.click();
                URL.revokeObjectURL(url);
                toast.success("PDF baixado.");
              })
              .catch((err) => toast.error(friendlyError(err)))
              .finally(() => setPdfPending(false));
          }}
        >
          {pdfPending ? "Gerando PDF…" : "Baixar relatório PDF"}
        </Button>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard
          title="Resumo da ficha"
          actions={<EditPatientButton onClick={() => setEditOpen(true)} />}
        >
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <dt className="text-xs font-medium text-muted">Nome</dt>
              <dd className="font-medium text-text-strong">{patient.fullName}</dd>
            </div>
            <div className="space-y-1">
              <dt className="text-xs font-medium text-muted">Nascimento</dt>
              <dd className="font-medium text-text-strong">{patient.birthDate}</dd>
            </div>
            <div className="space-y-1">
              <dt className="text-xs font-medium text-muted">Sexo</dt>
              <dd className="font-medium text-text-strong">{sexLabel(patient.sex)}</dd>
            </div>
            <div className="space-y-1">
              <dt className="text-xs font-medium text-muted">Município</dt>
              <dd className="font-medium text-text-strong">
                {displayOrDash(patient.municipality)}
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="text-xs font-medium text-muted">Status do perfil</dt>
              <dd>
                <Badge variant={patient.profileStatus === "PENDING_CAREGIVER" ? "pending" : "success"}>
                  {patient.profileStatus === "PENDING_CAREGIVER"
                    ? "Cuidador pendente"
                    : "Completo"}
                </Badge>
              </dd>
            </div>
          </dl>
        </SectionCard>

        <EditPatientModal
          patient={patient}
          open={editOpen}
          onClose={() => setEditOpen(false)}
        />

        <SectionCard
          title="Cuidador do paciente"
          description="Envie um convite por e-mail para vincular o responsável."
        >
          <div id="convite" />
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(e) => void onInvite(e)}
          >
            <div className="min-w-0 flex-1">
              <Field
                label="E-mail do cuidador"
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                required
                placeholder="cuidador@email.com"
              />
            </div>
            <Button type="submit" disabled={inviteMut.isPending} className="shrink-0">
              {inviteMut.isPending ? "Enviando…" : "Enviar convite"}
            </Button>
          </form>
          <div className="mt-5">
            <h3 className="text-sm font-semibold text-text-strong">Convites pendentes</h3>
            {invitesQuery.isLoading ? (
              <div className="mt-2 space-y-2">
                <Skeleton className="h-14 w-full rounded-2xl" />
                <Skeleton className="h-14 w-full rounded-2xl" />
              </div>
            ) : pendingInvites.length === 0 ? (
              <p className="mt-2 text-sm text-muted">Nenhum convite pendente.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {pendingInvites.map((invite) => (
                  <li
                    key={invite.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line/80 bg-soft/70 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-text-strong">{invite.email}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <Badge variant="pending">Pendente</Badge>
                        <span className="text-xs text-muted">
                          expira {new Date(invite.expiresAt).toLocaleString("pt-BR")}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="text-sm font-semibold text-primary transition hover:text-primary-dark disabled:opacity-50"
                      disabled={resendMut.isPending}
                      onClick={() => resendMut.mutate(invite.id)}
                    >
                      Reenviar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
