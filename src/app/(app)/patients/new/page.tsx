"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import { SoftDateField } from "@/components/soft-date-field";
import { useToast } from "@/components/toast";
import { Button, Field, PageHeader, SectionCard, SoftSelect } from "@/components/ui";
import { friendlyError } from "@/lib/api/client";
import { createPatient, searchCaregivers } from "@/lib/api/patients";
import type { CaregiverSummary } from "@/lib/api/types";
import { useAuthStore } from "@/stores/auth-store";

function normalizeCaregiverQuery(raw: string) {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");
  // CPF completo ou trecho (≥3 dígitos, com ou sem máscara) → só dígitos
  if (digits.length >= 3 && /^[\d.\-\s]+$/.test(trimmed)) {
    return digits;
  }
  return trimmed;
}

function canSearchCaregiver(q: string) {
  if (!q) return false;
  const digits = q.replace(/\D/g, "");
  return digits.length >= 3 || q.length >= 2;
}

export default function NewPatientPage() {
  const router = useRouter();
  const session = useAuthStore((s) => s.session);
  const toast = useToast();
  const [fullName, setFullName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [sex, setSex] = useState("NOT_INFORMED");
  const [caregiverEmail, setCaregiverEmail] = useState("");
  const [caregiverQuery, setCaregiverQuery] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [selectedCaregiver, setSelectedCaregiver] = useState<CaregiverSummary | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(normalizeCaregiverQuery(caregiverQuery)), 300);
    return () => clearTimeout(t);
  }, [caregiverQuery]);

  const search = useQuery({
    queryKey: ["caregiver-search", debouncedQ],
    queryFn: () => searchCaregivers(debouncedQ),
    enabled: !!session && canSearchCaregiver(debouncedQ) && !selectedCaregiver,
  });

  function pickCaregiver(c: CaregiverSummary) {
    setSelectedCaregiver(c);
    setCaregiverEmail(c.email);
    setCaregiverQuery("");
  }

  function clearCaregiver() {
    setSelectedCaregiver(null);
    setCaregiverEmail("");
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    try {
      const email = caregiverEmail.trim().toLowerCase();
      const created = await createPatient({
        fullName: fullName.trim(),
        birthDate,
        sex,
        caregiverEmail: email,
        clinicalProfile: {
          diagnosisConfirmed: false,
          autismSupportLevel: "NOT_INFORMED",
        },
        clinicalTraits: [],
        allergies: [],
      });
      toast.success("Paciente cadastrado.");
      router.replace(`/patients/${created.id}/consultations`);
    } catch (err) {
      toast.error(friendlyError(err));
      setPending(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Novo paciente"
        display
        subtitle="Cadastre a criança e vincule um cuidador já existente ou envie um convite por e-mail."
        actions={
          <Link href="/patients">
            <Button type="button" variant="secondary">
              Voltar à lista
            </Button>
          </Link>
        }
      />

      <form className="space-y-5" onSubmit={(e) => void onSubmit(e)}>
        <SectionCard
          title="Dados da criança"
          description="Informações básicas usadas na ficha e nas consultas."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field
                label="Nome da criança"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                placeholder="Nome completo"
              />
            </div>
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
                options={[
                  { value: "FEMALE", label: "Feminino" },
                  { value: "MALE", label: "Masculino" },
                  { value: "INTERSEX", label: "Intersexo" },
                  { value: "NOT_INFORMED", label: "Prefiro não informar" },
                ]}
              />
            </label>
          </div>
        </SectionCard>

        <SectionCard
          title="Cuidador"
          description="Busque por nome, e-mail ou CPF (com ou sem pontuação), ou informe um e-mail para convite."
        >
          {selectedCaregiver ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-soft/60 px-4 py-3">
              <div className="min-w-0">
                <p className="font-semibold text-text-strong">{selectedCaregiver.fullName}</p>
                <p className="text-sm text-muted">
                  {selectedCaregiver.email}
                  {selectedCaregiver.cpfMasked ? ` · CPF ${selectedCaregiver.cpfMasked}` : ""}
                  {` · ${selectedCaregiver.patientCount} paciente(s)`}
                </p>
              </div>
              <Button type="button" variant="secondary" onClick={clearCaregiver}>
                Trocar
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <Field
                label="Buscar cuidador (nome, e-mail ou CPF)"
                value={caregiverQuery}
                onChange={(e) => setCaregiverQuery(e.target.value)}
                placeholder="Nome, e-mail ou CPF"
              />
              {canSearchCaregiver(debouncedQ) ? (
                <div className="max-h-56 overflow-auto rounded-2xl border border-line bg-card">
                  {search.isLoading ? (
                    <p className="px-4 py-3 text-sm text-muted">Buscando…</p>
                  ) : (search.data ?? []).length === 0 ? (
                    <p className="px-4 py-3 text-sm text-muted">Nenhum cuidador encontrado.</p>
                  ) : (
                    <ul>
                      {(search.data ?? []).map((c) => (
                        <li key={c.userId} className="border-b border-line last:border-0">
                          <button
                            type="button"
                            className="flex w-full flex-col items-start px-4 py-3 text-left transition hover:bg-soft"
                            onClick={() => pickCaregiver(c)}
                          >
                            <span className="font-semibold text-text-strong">{c.fullName}</span>
                            <span className="text-sm text-muted">
                              {c.email}
                              {c.code ? ` · ${c.code}` : ""}
                              {` · ${c.patientCount} paciente(s)`}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
              <Field
                label="Ou informe o e-mail para convite"
                type="email"
                value={caregiverEmail}
                onChange={(e) => setCaregiverEmail(e.target.value)}
                required
                placeholder="cuidador@email.com"
              />
            </div>
          )}
        </SectionCard>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending || !caregiverEmail.trim()}>
            {pending ? "Cadastrando…" : "Cadastrar e abrir consultas"}
          </Button>
          <Button type="button" variant="secondary" onClick={() => router.push("/patients")}>
            Cancelar
          </Button>
        </div>
      </form>
    </div>
  );
}
