"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarPlus, Plus, Stethoscope, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import { ScheduleConsultationModal } from "@/components/schedule-consultation-modal";
import {
  Avatar,
  Button,
  ErrorText,
  Field,
  SearchField,
  StatusBadge,
} from "@/components/ui";
import { authErrorMessage } from "@/lib/api/client";
import { createConsultation } from "@/lib/api/consultations";
import { MAX_PAGE_SIZE, pageContent } from "@/lib/api/pagination";
import { createPatient, listPatients } from "@/lib/api/patients";
import { useAuthStore } from "@/stores/auth-store";
import { useWorkplaceStore } from "@/stores/workplace-store";

type Intent = "schedule" | "start";
type Step = "intent" | "patient" | "create";

type Props = {
  open: boolean;
  onClose: () => void;
};

export function NewConsultationFlow({ open, onClose }: Props) {
  if (!open) return null;
  return <NewConsultationFlowSession onClose={onClose} />;
}

function NewConsultationFlowSession({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useAuthStore((s) => s.session);
  const careSiteId = useWorkplaceStore((s) => s.careSiteId);

  const [step, setStep] = useState<Step>("intent");
  const [intent, setIntent] = useState<Intent | null>(null);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [schedulePatientId, setSchedulePatientId] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [sex, setSex] = useState("NOT_INFORMED");
  const [caregiverEmail, setCaregiverEmail] = useState("");

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(search.trim()), 250);
    return () => window.clearTimeout(t);
  }, [search]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !schedulePatientId) onClose();
    }
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, schedulePatientId]);

  const patients = useQuery({
    queryKey: ["patients", debounced, "new-consult-flow"],
    queryFn: () =>
      listPatients(
        debounced ? { q: debounced, size: MAX_PAGE_SIZE } : { size: MAX_PAGE_SIZE },
      ),
    enabled: step === "patient" && !!session,
  });

  const startNow = useMutation({
    mutationFn: (patientId: string) => {
      if (!careSiteId) {
        throw new Error(
          "Selecione a unidade de atendimento no topo da tela antes de iniciar.",
        );
      }
      return createConsultation(patientId, {
        startNow: true,
        title: "Consulta sem agendamento",
        careSiteId,
      });
    },
    onSuccess: async (c, patientId) => {
      await queryClient.invalidateQueries({ queryKey: ["my-consultations"] });
      await queryClient.invalidateQueries({ queryKey: ["consultations", patientId] });
      onClose();
      router.push(`/patients/${patientId}/consultations/${c.id}`);
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  const createChild = useMutation({
    mutationFn: () =>
      createPatient({
        fullName: fullName.trim(),
        birthDate,
        sex,
        caregiverEmail: caregiverEmail.trim().toLowerCase(),
        clinicalProfile: {
          diagnosisConfirmed: false,
          autismSupportLevel: "NOT_INFORMED",
        },
        clinicalTraits: [],
        allergies: [],
      }),
    onSuccess: async (patient) => {
      await queryClient.invalidateQueries({ queryKey: ["patients"] });
      setError(null);
      if (intent === "schedule") {
        setSchedulePatientId(patient.id);
      } else {
        startNow.mutate(patient.id);
      }
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  function pickIntent(next: Intent) {
    setIntent(next);
    setError(null);
    setStep("patient");
  }

  function pickPatient(patientId: string) {
    setError(null);
    if (intent === "schedule") {
      setSchedulePatientId(patientId);
      return;
    }
    startNow.mutate(patientId);
  }

  function onCreateSubmit(e: FormEvent) {
    e.preventDefault();
    createChild.mutate();
  }

  const busy = startNow.isPending || createChild.isPending;
  const title =
    step === "intent"
      ? "Nova consulta"
      : step === "create"
        ? "Cadastrar criança"
        : intent === "schedule"
          ? "Agendar consulta"
          : "Iniciar consulta";

  return (
    <>
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6"
        role="dialog"
        aria-modal
        aria-labelledby="new-consult-title"
      >
        <button
          type="button"
          className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
          aria-label="Fechar"
          onClick={() => {
            if (!busy) onClose();
          }}
        />
        <div className="relative flex max-h-[min(90vh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-[1.5rem] border border-line/80 bg-card shadow-[var(--shadow-card)]">
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line/70 px-5 py-4">
            <div className="min-w-0">
              {step !== "intent" ? (
                <button
                  type="button"
                  className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-muted transition hover:text-text-strong"
                  onClick={() => {
                    setError(null);
                    if (step === "create") setStep("patient");
                    else setStep("intent");
                  }}
                  disabled={busy}
                >
                  <ArrowLeft size={14} />
                  Voltar
                </button>
              ) : null}
              <h2
                id="new-consult-title"
                className="font-display text-xl font-semibold tracking-tight text-text-strong"
              >
                {title}
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                {step === "intent"
                  ? "Escolha como deseja iniciar o atendimento."
                  : step === "create"
                    ? "Cadastro rápido para seguir direto à consulta."
                    : "Selecione um paciente ou cadastre uma nova criança."}
              </p>
            </div>
            <button
              type="button"
              className="rounded-full p-2 text-muted transition hover:bg-soft hover:text-text-strong"
              onClick={onClose}
              disabled={busy}
              aria-label="Fechar"
            >
              <X size={18} />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <ErrorText>{error}</ErrorText>

            {step === "intent" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => pickIntent("schedule")}
                  className="flex flex-col items-start gap-3 rounded-[1.25rem] border border-line/80 bg-soft/40 p-4 text-left transition duration-200 hover:border-primary/35 hover:bg-primary-soft/40"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                    <CalendarPlus size={22} strokeWidth={1.75} />
                  </span>
                  <span>
                    <span className="block font-semibold text-text-strong">Agendar</span>
                    <span className="mt-1 block text-sm text-muted">
                      Escolher dia e horário na agenda.
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => pickIntent("start")}
                  className="flex flex-col items-start gap-3 rounded-[1.25rem] border border-line/80 bg-soft/40 p-4 text-left transition duration-200 hover:border-primary/35 hover:bg-primary-soft/40"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                    <Stethoscope size={22} strokeWidth={1.75} />
                  </span>
                  <span>
                    <span className="block font-semibold text-text-strong">Iniciar agora</span>
                    <span className="mt-1 block text-sm text-muted">
                      Abrir atendimento imediato sem agendar.
                    </span>
                  </span>
                </button>
              </div>
            ) : null}

            {step === "patient" ? (
              <div className="space-y-4">
                <SearchField
                  placeholder="Nome ou código do paciente"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Buscar paciente"
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  onClick={() => {
                    setError(null);
                    setStep("create");
                  }}
                >
                  <Plus size={16} />
                  Cadastrar nova criança
                </Button>

                {patients.isLoading ? (
                  <p className="text-sm text-muted">Carregando pacientes…</p>
                ) : pageContent(patients.data).length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-line bg-soft/50 px-4 py-8 text-center text-sm text-muted">
                    Nenhum paciente encontrado. Cadastre uma nova criança.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {pageContent(patients.data).map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => pickPatient(p.id)}
                          className="flex w-full items-center gap-3 rounded-[1.1rem] border border-line/80 bg-card px-3.5 py-3 text-left transition duration-200 hover:border-primary/30 hover:bg-soft/60 disabled:opacity-60"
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
              </div>
            ) : null}

            {step === "create" ? (
              <form className="space-y-4" onSubmit={(e) => void onCreateSubmit(e)}>
                <Field
                  label="Nome da criança"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  placeholder="Nome completo"
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    label="Nascimento"
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    required
                  />
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium text-text-strong">Sexo</span>
                    <select
                      className="w-full rounded-2xl border border-input-border bg-input-bg px-4 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                      value={sex}
                      onChange={(e) => setSex(e.target.value)}
                    >
                      <option value="FEMALE">Feminino</option>
                      <option value="MALE">Masculino</option>
                      <option value="INTERSEX">Intersexo</option>
                      <option value="NOT_INFORMED">Prefiro não informar</option>
                    </select>
                  </label>
                </div>
                <Field
                  label="E-mail do cuidador"
                  type="email"
                  value={caregiverEmail}
                  onChange={(e) => setCaregiverEmail(e.target.value)}
                  required
                  placeholder="cuidador@email.com"
                />
                <p className="text-xs text-muted">
                  Cadastro rápido para a consulta. Perfil completo (município, clínico, alergias) em{" "}
                  <Link
                    href="/patients/new"
                    className="font-medium text-primary underline-offset-2 hover:underline"
                    onClick={onClose}
                  >
                    Novo paciente
                  </Link>
                  .
                </p>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={busy || !fullName.trim() || !birthDate || !caregiverEmail.trim()}
                >
                  {createChild.isPending
                    ? "Cadastrando…"
                    : intent === "schedule"
                      ? "Cadastrar e agendar"
                      : "Cadastrar e iniciar"}
                </Button>
              </form>
            ) : null}
          </div>
        </div>
      </div>

      <ScheduleConsultationModal
        open={!!schedulePatientId}
        mode={
          schedulePatientId
            ? { kind: "create", patientId: schedulePatientId }
            : null
        }
        onClose={() => {
          setSchedulePatientId(null);
          onClose();
        }}
        onDone={(c) => {
          const pid = schedulePatientId;
          setSchedulePatientId(null);
          onClose();
          if (pid) router.push(`/patients/${pid}/consultations/${c.id}`);
        }}
      />
    </>
  );
}
