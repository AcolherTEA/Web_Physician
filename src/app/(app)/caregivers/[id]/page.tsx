"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useState } from "react";

import { PatientEntryModal, type PatientEntryTarget } from "@/components/patient-entry-modal";
import {
  Avatar,
  BackLink,
  EmptyState,
  ErrorText,
  PageHeader,
  StatusBadge,
} from "@/components/ui";
import { authErrorMessage } from "@/lib/api/client";
import { getCaregiver } from "@/lib/api/patients";
import { useAuthStore } from "@/stores/auth-store";

export default function CaregiverDetailPage() {
  const params = useParams<{ id: string }>();
  const session = useAuthStore((s) => s.session);
  const [selected, setSelected] = useState<PatientEntryTarget | null>(null);

  const query = useQuery({
    queryKey: ["caregiver", params.id],
    queryFn: () => getCaregiver(params.id),
    enabled: !!session && !!params.id,
  });

  if (query.isLoading) return <p className="text-sm text-muted">Carregando…</p>;
  if (query.error) return <ErrorText>{authErrorMessage(query.error)}</ErrorText>;
  const caregiver = query.data;
  if (!caregiver) return <EmptyState>Cuidador não encontrado.</EmptyState>;

  return (
    <div>
      <BackLink href="/caregivers" className="mb-4">
        Voltar à lista de cuidadores
      </BackLink>
      <PageHeader
        title={caregiver.fullName}
        display
        subtitle={`${caregiver.email}${caregiver.cpfMasked ? ` · ${caregiver.cpfMasked}` : ""}`}
      />
      <h2 className="mb-3 font-display text-xl font-semibold text-text-strong">
        Pacientes vinculados
      </h2>
      {!caregiver.patients.length ? (
        <EmptyState>Nenhum paciente vinculado.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {caregiver.patients.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setSelected(p)}
                className="flex w-full items-center gap-3 rounded-2xl border border-line bg-card p-4 text-left shadow-[var(--shadow-card)] transition hover:border-primary/40"
              >
                <Avatar name={p.fullName} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-text-strong">{p.fullName}</p>
                  <p className="font-mono text-xs text-muted">{p.code}</p>
                </div>
                <StatusBadge status={p.profileStatus} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <PatientEntryModal
        patient={selected}
        open={!!selected}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
