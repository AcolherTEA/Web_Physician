"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { Suspense, useMemo, useState } from "react";

import { PatientNav } from "@/components/patient-nav";
import { PatientProfileModal } from "@/components/patient-profile-modal";
import { Avatar, BackLink, Button, StatusBadge } from "@/components/ui";
import { getPatient } from "@/lib/api/patients";
import { useEmbedMode } from "@/lib/embed";
import { useAuthStore } from "@/stores/auth-store";

function usePatientBack(patientId: string, pathname: string) {
  return useMemo(() => {
    const base = `/patients/${patientId}`;
    const consultationsBase = `${base}/consultations`;

    // Lista de consultas é a entrada ao clicar no paciente → volta à lista
    if (pathname === consultationsBase || pathname === `${consultationsBase}/`) {
      return { href: "/patients", label: "Voltar à lista de pacientes" };
    }
    if (pathname.startsWith(`${consultationsBase}/`)) {
      return { href: consultationsBase, label: "Voltar às consultas" };
    }
    if (pathname === base || pathname === `${base}/`) {
      return { href: "/patients", label: "Voltar à lista de pacientes" };
    }
    // Cuidado / Análises / Registro / subpáginas
    return { href: base, label: "Voltar ao perfil" };
  }, [patientId, pathname]);
}

function PatientLayoutInner({ children }: { children: React.ReactNode }) {
  const params = useParams<{ id: string }>();
  const pathname = usePathname();
  const embed = useEmbedMode();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);
  const [profileOpen, setProfileOpen] = useState(false);
  const back = usePatientBack(patientId, pathname);
  const query = useQuery({
    queryKey: ["patient", patientId],
    queryFn: () => getPatient(patientId),
    enabled: !!session && !!patientId,
  });
  const patient = query.data;
  const isConsultations = pathname.includes(`/patients/${patientId}/consultations`);

  return (
    <div className={`space-y-4 ${embed ? "p-1" : ""}`}>
      {!embed ? <BackLink href={back.href}>{back.label}</BackLink> : null}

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
          {!embed ? (
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={patient.profileStatus} />
              {isConsultations ? (
                <Button type="button" variant="secondary" onClick={() => setProfileOpen(true)}>
                  Perfil do paciente
                </Button>
              ) : (
                <>
                  <Link href={`/patients/${patientId}/consultations`}>
                    <Button type="button">Consultas</Button>
                  </Link>
                  <Link href={`/patients/${patientId}/medications`}>
                    <Button type="button" variant="secondary">
                      Prescrever
                    </Button>
                  </Link>
                  <Link href={`/patients/${patientId}/analysis`}>
                    <Button type="button" variant="secondary">
                      Análises
                    </Button>
                  </Link>
                </>
              )}
            </div>
          ) : (
            <StatusBadge status={patient.profileStatus} />
          )}
        </div>
      ) : (
        <p className="text-sm text-muted">Carregando ficha…</p>
      )}

      {!isConsultations ? <PatientNav patientId={patientId} embed={embed} /> : null}

      <div key={pathname} className="panel-fade-in">
        {children}
      </div>

      {!embed ? (
        <PatientProfileModal
          patientId={patientId}
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
        />
      ) : null}
    </div>
  );
}

export default function PatientLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Carregando ficha…</p>}>
      <PatientLayoutInner>{children}</PatientLayoutInner>
    </Suspense>
  );
}
