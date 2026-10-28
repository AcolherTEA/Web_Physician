"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";

import { PatientNav } from "@/components/patient-nav";
import { Avatar, Button, StatusBadge } from "@/components/ui";
import { getPatient } from "@/lib/api/patients";
import { useAuthStore } from "@/stores/auth-store";

export default function PatientLayout({ children }: { children: React.ReactNode }) {
  const params = useParams<{ id: string }>();
  const pathname = usePathname();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);
  const query = useQuery({
    queryKey: ["patient", patientId],
    queryFn: () => getPatient(patientId),
    enabled: !!session && !!patientId,
  });
  const patient = query.data;

  return (
    <div className="space-y-4">
      {patient ? (
        <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-line bg-card p-5 shadow-[var(--shadow-card)]">
          <div className="flex min-w-0 items-start gap-3">
            <Avatar name={patient.fullName} />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Paciente</p>
              <h1 className="font-display text-2xl font-semibold text-text-strong md:text-3xl">
                {patient.fullName}
              </h1>
              <p className="mt-1 font-mono text-sm text-muted">{patient.code}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={patient.profileStatus} />
            <Link href={`/patients/${patientId}/medications`}>
              <Button type="button" variant="secondary">
                Prescrever
              </Button>
            </Link>
            <Link href={`/patients/${patientId}#convite`}>
              <Button type="button" variant="secondary">
                Convidar cuidador
              </Button>
            </Link>
            <Link href={`/patients/${patientId}/analysis`}>
              <Button type="button">Análises</Button>
            </Link>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">Carregando ficha…</p>
      )}
      <PatientNav patientId={patientId} />
      <div key={pathname} className="panel-fade-in">
        {children}
      </div>
    </div>
  );
}
