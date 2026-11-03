"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useState } from "react";

import { PatientEntryModal, type PatientEntryTarget } from "@/components/patient-entry-modal";
import { PageSkeleton, QueryErrorState } from "@/components/skeleton";
import {
  Avatar,
  EmptyState,
  HistoryBackButton,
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

  if (query.isLoading) {
    return (
      <div>
        <HistoryBackButton fallbackHref="/caregivers" className="mb-4" />
        <PageSkeleton variant="list" />
      </div>
    );
  }
  if (query.error) {
    return (
      <div>
        <HistoryBackButton fallbackHref="/caregivers" className="mb-4" />
        <QueryErrorState
          message={authErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }
  const caregiver = query.data;
  if (!caregiver) return <EmptyState>Cuidador não encontrado.</EmptyState>;

  return (
    <div>
      <HistoryBackButton fallbackHref="/caregivers" className="mb-4" />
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
                className="flex w-full items-center gap-3 rounded-[1.25rem] border border-line/80 bg-card p-4 text-left shadow-[var(--shadow-soft)] transition duration-200 hover:border-primary/30 hover:shadow-[var(--shadow-card)]"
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
