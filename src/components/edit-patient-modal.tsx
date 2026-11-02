"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, X } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";

import { SoftDateField } from "@/components/soft-date-field";
import { useToast } from "@/components/toast";
import { Button, Field, SoftSelect } from "@/components/ui";
import { friendlyError } from "@/lib/api/client";
import {
  updatePatient,
  type PatientDetail,
  type UpdatePatientBody,
} from "@/lib/api/patients";

const PLACEHOLDERS = new Set(["a definir", "pendente", "a_definir", "00000000000"]);

const SEX_OPTIONS = [
  { value: "FEMALE", label: "Feminino" },
  { value: "MALE", label: "Masculino" },
  { value: "INTERSEX", label: "Intersexo" },
  { value: "UNKNOWN", label: "Desconhecido" },
  { value: "NOT_INFORMED", label: "Prefiro não informar" },
];

function cleanPlaceholder(value?: string | null) {
  if (!value?.trim()) return "";
  if (PLACEHOLDERS.has(value.trim().toLowerCase())) return "";
  return value.trim();
}

function normalizeSex(sex?: string | null) {
  const s = (sex ?? "NOT_INFORMED").toUpperCase();
  if (s === "M" || s === "MASCULINO") return "MALE";
  if (s === "F" || s === "FEMININO") return "FEMALE";
  if (SEX_OPTIONS.some((o) => o.value === s)) return s;
  return "NOT_INFORMED";
}

function buildUpdateBody(
  patient: PatientDetail,
  demographics: {
    fullName: string;
    birthDate: string;
    municipality: string;
    sex: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
    emergencyContactRelation: string;
    emergencyContactEmail: string;
  },
): UpdatePatientBody {
  const profile = patient.clinicalProfile;
  return {
    fullName: demographics.fullName.trim(),
    birthDate: demographics.birthDate,
    municipality: demographics.municipality.trim() || "A definir",
    sex: demographics.sex || "NOT_INFORMED",
    emergencyContactName: demographics.emergencyContactName.trim() || "A definir",
    emergencyContactPhone: demographics.emergencyContactPhone.trim() || "00000000000",
    emergencyContactRelation: demographics.emergencyContactRelation.trim() || undefined,
    emergencyContactEmail: demographics.emergencyContactEmail.trim() || undefined,
    notes: patient.notes ?? undefined,
    clinicalProfile: {
      diagnosisConfirmed: profile?.diagnosisConfirmed ?? false,
      diagnosisDate: profile?.diagnosisDate ?? null,
      autismSupportLevel: profile?.autismSupportLevel ?? "NOT_INFORMED",
    },
    clinicalTraits: (patient.clinicalTraits ?? []).map((t) => ({
      catalogCode: t.catalogCode ?? null,
      category: t.category ?? null,
      customLabel: t.customLabel ?? null,
      notes: t.notes ?? null,
      observedFrom: t.observedFrom ?? null,
    })),
    allergies: (patient.allergies ?? []).map((a) => ({
      allergyType: a.allergyType,
      substance: a.substance,
      reactionNotes: a.reactionNotes ?? null,
      observedFrom: a.observedFrom ?? null,
    })),
  };
}

type Props = {
  patient: PatientDetail;
  open: boolean;
  onClose: () => void;
};

function EditPatientModalForm({ patient, onClose }: { patient: PatientDetail; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [fullName, setFullName] = useState(patient.fullName);
  const [birthDate, setBirthDate] = useState(patient.birthDate);
  const [sex, setSex] = useState(normalizeSex(patient.sex));
  const [municipality, setMunicipality] = useState(cleanPlaceholder(patient.municipality));
  const [emergencyContactName, setEmergencyContactName] = useState(
    cleanPlaceholder(patient.emergencyContactName),
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    cleanPlaceholder(patient.emergencyContactPhone),
  );
  const [emergencyContactRelation, setEmergencyContactRelation] = useState(
    patient.emergencyContactRelation?.trim() || "",
  );
  const [emergencyContactEmail, setEmergencyContactEmail] = useState(
    patient.emergencyContactEmail?.trim() || "",
  );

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
  }, [onClose]);

  const save = useMutation({
    mutationFn: () =>
      updatePatient(
        patient.id,
        buildUpdateBody(patient, {
          fullName,
          birthDate,
          municipality,
          sex,
          emergencyContactName,
          emergencyContactPhone,
          emergencyContactRelation,
          emergencyContactEmail,
        }),
      ),
    onSuccess: async () => {
      toast.success("Informações do paciente atualizadas.");
      await qc.invalidateQueries({ queryKey: ["patient", patient.id] });
      await qc.invalidateQueries({ queryKey: ["patients"] });
      onClose();
    },
    onError: (err) => toast.error(friendlyError(err)),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error("Informe o nome do paciente.");
      return;
    }
    if (!birthDate) {
      toast.error("Informe a data de nascimento.");
      return;
    }
    save.mutate();
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal
      aria-labelledby="edit-patient-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        aria-label="Fechar"
        onClick={onClose}
      />
      <div className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-line bg-card shadow-2xl sm:rounded-3xl">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Ficha do paciente
            </p>
            <h2
              id="edit-patient-title"
              className="mt-1 font-display text-xl font-semibold text-text-strong"
            >
              Editar informações
            </h2>
            <p className="mt-1 font-mono text-xs text-muted">{patient.code}</p>
          </div>
          <Button type="button" variant="ghost" onClick={onClose} aria-label="Fechar" className="shrink-0">
            <X size={18} />
          </Button>
        </header>

        <form
          onSubmit={(e) => void onSubmit(e)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <Field
              label="Nome completo"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              autoComplete="name"
            />
            <SoftDateField
              label="Data de nascimento"
              value={birthDate}
              onChange={setBirthDate}
              required
            />
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-text-strong">Sexo</span>
              <SoftSelect
                aria-label="Sexo"
                value={sex}
                onChange={setSex}
                options={SEX_OPTIONS}
              />
            </label>
            <Field
              label="Município"
              value={municipality}
              onChange={(e) => setMunicipality(e.target.value)}
              placeholder="Ex.: Fortaleza"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Contato de emergência"
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
                placeholder="Nome"
              />
              <Field
                label="Telefone"
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
                placeholder="(85) 90000-0000"
                inputMode="tel"
              />
            </div>
            <Field
              label="E-mail de emergência"
              type="email"
              value={emergencyContactEmail}
              onChange={(e) => setEmergencyContactEmail(e.target.value)}
              placeholder="aviso@exemplo.com"
            />
            <Field
              label="Parentesco / relação"
              value={emergencyContactRelation}
              onChange={(e) => setEmergencyContactRelation(e.target.value)}
              placeholder="Ex.: mãe, pai, avó"
            />
          </div>

          <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line px-5 py-4">
            <Button type="button" variant="secondary" onClick={onClose} disabled={save.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Salvando…" : "Salvar"}
            </Button>
          </footer>
        </form>
      </div>
    </div>
  );
}

export function EditPatientModal({ patient, open, onClose }: Props) {
  if (!open) return null;
  return <EditPatientModalForm key={patient.id} patient={patient} onClose={onClose} />;
}

export function EditPatientButton({
  onClick,
  className = "",
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="secondary"
      onClick={onClick}
      className={`!min-h-9 !px-3 !py-1.5 text-xs ${className}`}
    >
      <Pencil size={14} aria-hidden />
      Editar
    </Button>
  );
}
