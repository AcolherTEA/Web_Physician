"use client";

import { ClipboardList, UserRound, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { Avatar, Button, StatusBadge } from "@/components/ui";
export type PatientEntryTarget = {
  id: string;
  code: string;
  fullName: string;
  profileStatus: string;
  birthDate?: string | null;
};

type Props = {
  patient: PatientEntryTarget | null;
  open: boolean;
  onClose: () => void;
};

export function PatientEntryModal({ patient, open, onClose }: Props) {
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open || !patient) return null;

  function goConsultations() {
    onClose();
    router.push(`/patients/${patient!.id}/consultations`);
  }

  function goProfile() {
    onClose();
    router.push(`/patients/${patient!.id}`);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal
      aria-labelledby="patient-entry-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        aria-label="Fechar"
        onClick={onClose}
      />
      <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-line bg-card shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <Avatar name={patient.fullName} />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Paciente</p>
              <h2 id="patient-entry-title" className="font-display text-xl font-semibold text-text-strong">
                {patient.fullName}
              </h2>
              <p className="mt-0.5 font-mono text-xs text-muted">{patient.code}</p>
              <div className="mt-2">
                <StatusBadge status={patient.profileStatus} />
              </div>
            </div>
          </div>
          <Button type="button" variant="ghost" className="!px-2" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </Button>
        </div>

        <div className="grid gap-3 p-5 sm:grid-cols-2">
          <button
            type="button"
            onClick={goConsultations}
            className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-soft/50 p-4 text-left transition hover:border-primary/50 hover:bg-primary-soft/50"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <ClipboardList size={22} />
            </span>
            <span>
              <span className="block font-display text-lg font-semibold text-text-strong">Consultas</span>
              <span className="mt-1 block text-sm text-muted">
                Agendar, iniciar ou continuar o atendimento.
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={goProfile}
            className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-soft/50 p-4 text-left transition hover:border-primary/50 hover:bg-primary-soft/50"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <UserRound size={22} />
            </span>
            <span>
              <span className="block font-display text-lg font-semibold text-text-strong">Perfil</span>
              <span className="mt-1 block text-sm text-muted">
                Ficha, cuidado, análises e registros do paciente.
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
