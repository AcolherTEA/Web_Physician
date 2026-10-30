"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { Suspense } from "react";

import { PatientNav } from "@/components/patient-nav";
import { PageSkeleton, Skeleton } from "@/components/skeleton";
import { Avatar, HistoryBackButton, StatusBadge } from "@/components/ui";
import { getPatient } from "@/lib/api/patients";
import { useEmbedMode } from "@/lib/embed";
import { useAuthStore } from "@/stores/auth-store";

function PatientModeToggle({
  patientId,
  mode,
}: {
  patientId: string;
  mode: "profile" | "consultations";
}) {
  const base = `/patients/${patientId}`;
  return (
    <div
      role="tablist"
      aria-label="Área do paciente"
      className="grid w-full grid-cols-2 rounded-full border border-line/80 bg-soft p-1 shadow-[var(--shadow-soft)] sm:inline-grid sm:w-auto"
    >
      <Link
        href={base}
        role="tab"
        aria-selected={mode === "profile"}
        className={`rounded-full px-3 py-2 text-center text-sm font-semibold transition duration-200 sm:px-4 ${
          mode === "profile"
            ? "bg-card text-primary shadow-[var(--shadow-soft)]"
            : "text-muted hover:text-text-strong"
        }`}
      >
        Perfil
      </Link>
      <Link
        href={`${base}/consultations`}
        role="tab"
        aria-selected={mode === "consultations"}
        className={`rounded-full px-3 py-2 text-center text-sm font-semibold transition duration-200 sm:px-4 ${
          mode === "consultations"
            ? "bg-card text-primary shadow-[var(--shadow-soft)]"
            : "text-muted hover:text-text-strong"
        }`}
      >
        Consultas
      </Link>
    </div>
  );
}

function PatientLayoutInner({ children }: { children: React.ReactNode }) {
  const params = useParams<{ id: string }>();
  const pathname = usePathname();
  const embed = useEmbedMode();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);
  const query = useQuery({
    queryKey: ["patient", patientId],
    queryFn: () => getPatient(patientId),
    enabled: !!session && !!patientId,
  });
  const patient = query.data;
  const consultationsBase = `/patients/${patientId}/consultations`;
  const isConsultations =
    pathname === consultationsBase ||
    pathname === `${consultationsBase}/` ||
    pathname.startsWith(`${consultationsBase}/`);
  const mode = isConsultations ? "consultations" : "profile";

  return (
    <div className={`space-y-5 ${embed ? "p-1" : ""}`}>
      {!embed ? <HistoryBackButton fallbackHref="/patients" /> : null}

      {patient ? (
        <div className="min-w-0 rounded-[1.25rem] border border-line/70 bg-card px-4 py-4 shadow-[var(--shadow-soft)] sm:px-6 sm:py-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3.5">
              <Avatar name={patient.fullName} className="h-12 w-12 text-base" />
              <div className="min-w-0">
                <h1 className="font-display text-xl font-semibold tracking-tight break-words text-text-strong sm:text-2xl md:text-3xl">
                  {patient.fullName}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <p className="font-mono text-sm text-muted">{patient.code}</p>
                  <StatusBadge status={patient.profileStatus} />
                </div>
              </div>
            </div>
            {!embed ? (
              <div className="w-full sm:w-auto">
                <PatientModeToggle patientId={patientId} mode={mode} />
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <div
          className="min-w-0 rounded-[1.25rem] border border-line/70 bg-card px-4 py-4 shadow-[var(--shadow-soft)] sm:px-6 sm:py-5"
          role="status"
          aria-label="Carregando ficha"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3.5">
              <Skeleton className="h-12 w-12 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-7 w-56 max-w-full sm:h-8" />
                <Skeleton className="h-4 w-32 rounded-full" />
              </div>
            </div>
            {!embed ? <Skeleton className="h-10 w-full rounded-full sm:w-52" /> : null}
          </div>
        </div>
      )}

      {!isConsultations ? <PatientNav patientId={patientId} embed={embed} /> : null}

      <div key={pathname} className="panel-fade-in">
        {children}
      </div>
    </div>
  );
}

export default function PatientLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<PageSkeleton variant="ficha" />}>
      <PatientLayoutInner>{children}</PatientLayoutInner>
    </Suspense>
  );
}
