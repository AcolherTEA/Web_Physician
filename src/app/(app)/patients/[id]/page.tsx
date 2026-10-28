"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useState } from "react";

import { Button, EmptyState, ErrorText, Field, SectionCard, StatusBadge } from "@/components/ui";
import { authErrorMessage } from "@/lib/api/client";
import {
  createCaregiverInvite,
  getPatient,
  listCaregiverInvites,
  resendCaregiverInvite,
} from "@/lib/api/patients";
import { useAuthStore } from "@/stores/auth-store";

export default function PatientDetailPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);
  const qc = useQueryClient();
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteOk, setInviteOk] = useState<string | null>(null);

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

  const inviteMut = useMutation({
    mutationFn: () =>
      createCaregiverInvite(patientId, { email: inviteEmail.trim().toLowerCase() }),
    onSuccess: async () => {
      setInviteOk("Convite enviado ou cuidador vinculado.");
      setInviteEmail("");
      setInviteError(null);
      await Promise.all([
        query.refetch(),
        qc.invalidateQueries({ queryKey: ["patient-invites", patientId] }),
      ]);
    },
    onError: (err) => {
      setInviteOk(null);
      setInviteError(authErrorMessage(err));
    },
  });

  const resendMut = useMutation({
    mutationFn: (inviteId: string) => resendCaregiverInvite(patientId, inviteId),
    onSuccess: async () => {
      setInviteOk("Convite reenviado.");
      await qc.invalidateQueries({ queryKey: ["patient-invites", patientId] });
    },
    onError: (err) => setInviteError(authErrorMessage(err)),
  });

  async function onInvite(e: FormEvent) {
    e.preventDefault();
    inviteMut.mutate();
  }

  if (query.isLoading) return <p className="text-sm text-muted">Carregando ficha…</p>;
  if (query.error) return <ErrorText>{authErrorMessage(query.error)}</ErrorText>;
  const patient = query.data;
  if (!patient) return <EmptyState>Paciente não encontrado.</EmptyState>;

  const pendingInvites = (invitesQuery.data ?? []).filter((i) => i.status === "PENDING");

  return (
    <div className="space-y-6">
      <SectionCard
        title="Consultas"
        description="Histórico clínico, agendamento e atendimento."
        actions={
          <Link href={`/patients/${patientId}/consultations`}>
            <Button type="button">Abrir consultas</Button>
          </Link>
        }
      >
        <p className="text-sm text-muted">
          Ao abrir o paciente pela lista, você entra direto nesta área de consultas.
        </p>
      </SectionCard>

      <SectionCard title="Resumo">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Nascimento</dt>
            <dd className="font-medium text-text-strong">{patient.birthDate}</dd>
          </div>
          <div>
            <dt className="text-muted">Município</dt>
            <dd className="font-medium text-text-strong">{patient.municipality || "—"}</dd>
          </div>
          <div>
            <dt className="text-muted">Status do perfil</dt>
            <dd className="mt-1">
              <StatusBadge status={patient.profileStatus} />
            </dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`/patients/${patient.id}/care`}>
            <Button type="button" variant="secondary">
              Abrir cuidado
            </Button>
          </Link>
          <Link href={`/patients/${patient.id}/analysis`}>
            <Button type="button" variant="secondary">
              Ver análises
            </Button>
          </Link>
          <Link href={`/patients/${patient.id}/record`}>
            <Button type="button" variant="secondary">
              Registro
            </Button>
          </Link>
        </div>
      </SectionCard>

      <SectionCard
        title="Convite / vínculo de cuidador"
        className="scroll-mt-24"
      >
        <div id="convite" />
        <form className="flex flex-wrap gap-2" onSubmit={(e) => void onInvite(e)}>
          <div className="min-w-[240px] flex-1">
            <Field
              label="E-mail do cuidador"
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              required
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" disabled={inviteMut.isPending}>
              {inviteMut.isPending ? "Enviando…" : "Convidar / vincular"}
            </Button>
          </div>
        </form>
        <ErrorText>{inviteError}</ErrorText>
        {inviteOk ? <p className="mt-2 text-sm text-primary">{inviteOk}</p> : null}

        <div className="mt-5 border-t border-line pt-4">
          <h3 className="text-sm font-semibold text-text-strong">Convites pendentes</h3>
          {invitesQuery.isLoading ? (
            <p className="mt-2 text-sm text-muted">Carregando convites…</p>
          ) : pendingInvites.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Nenhum convite pendente.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {pendingInvites.map((invite) => (
                <li
                  key={invite.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-soft px-3 py-2 text-sm"
                >
                  <div>
                    <p className="font-medium text-text-strong">{invite.email}</p>
                    <p className="text-xs text-muted">
                      {invite.status} · expira {new Date(invite.expiresAt).toLocaleString("pt-BR")}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={resendMut.isPending}
                    onClick={() => resendMut.mutate(invite.id)}
                  >
                    Reenviar
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </SectionCard>
    </div>
  );
}
