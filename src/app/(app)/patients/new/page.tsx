"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import { Button, ErrorText, Field, PageHeader, SectionCard } from "@/components/ui";
import { authErrorMessage } from "@/lib/api/client";
import { createPatient, searchCaregivers } from "@/lib/api/patients";
import type { CaregiverSummary } from "@/lib/api/types";
import { useAuthStore } from "@/stores/auth-store";

const selectClass =
  "w-full rounded-2xl border border-input-border bg-input-bg px-3 py-2.5 text-sm text-text outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20";

function normalizeCaregiverQuery(raw: string) {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");
  // CPF completo (com ou sem máscara) → envia só dígitos para o hash no backend
  if (digits.length === 11 && /^[\d.\-\s]+$/.test(trimmed)) {
    return digits;
  }
  return trimmed;
}

function canSearchCaregiver(q: string) {
  if (!q) return false;
  const digits = q.replace(/\D/g, "");
  return digits.length === 11 || q.length >= 2;
}

export default function NewPatientPage() {
  const router = useRouter();
  const session = useAuthStore((s) => s.session);
  const [fullName, setFullName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [sex, setSex] = useState("NOT_INFORMED");
  const [caregiverEmail, setCaregiverEmail] = useState("");
  const [caregiverQuery, setCaregiverQuery] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [selectedCaregiver, setSelectedCaregiver] = useState<CaregiverSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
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
    setError(null);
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
      router.replace(`/patients/${created.id}/consultations`);
    } catch (err) {
      setError(authErrorMessage(err));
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
            <Field
              label="Data de nascimento"
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              required
            />
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-text-strong">Sexo</span>
              <select
                className={selectClass}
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

        <ErrorText>{error}</ErrorText>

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
