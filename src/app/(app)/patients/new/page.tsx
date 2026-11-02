"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { SoftDateField } from "@/components/soft-date-field";
import { useToast } from "@/components/toast";
import { Button, Field, PageHeader, SectionCard, SoftMultiSelect, SoftSelect } from "@/components/ui";
import { friendlyError } from "@/lib/api/client";
import {
  createPatient,
  listClinicalCatalog,
  searchCaregivers,
  type AllergyBody,
  type ClinicalTraitBody,
} from "@/lib/api/patients";
import type { CaregiverSummary } from "@/lib/api/types";
import {
  ALLERGY_TYPE_LABEL,
  ALLERGY_TYPES,
  CLINICAL_CATEGORY_HINT,
  CLINICAL_CATEGORY_LABEL,
  CLINICAL_CATEGORY_ORDER,
  SUPPORT_LEVEL_LABEL,
  type AllergyType,
  type AutismSupportLevel,
  type ClinicalCatalogCategory,
} from "@/lib/clinical-labels";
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

function trimOrOmit(value: string): string | undefined {
  const t = value.trim();
  return t || undefined;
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

  const [municipality, setMunicipality] = useState("");
  const [emergencyContactName, setEmergencyContactName] = useState("");
  const [emergencyContactPhone, setEmergencyContactPhone] = useState("");
  const [emergencyContactRelation, setEmergencyContactRelation] = useState("");
  const [emergencyContactEmail, setEmergencyContactEmail] = useState("");

  const [diagnosisConfirmed, setDiagnosisConfirmed] = useState(false);
  const [diagnosisDate, setDiagnosisDate] = useState("");
  const [supportLevel, setSupportLevel] = useState<AutismSupportLevel>("NOT_INFORMED");

  const [selectedTraitCodes, setSelectedTraitCodes] = useState<Set<string>>(new Set());

  const [allergies, setAllergies] = useState<AllergyBody[]>([]);
  const [allergyType, setAllergyType] = useState<AllergyType>("FOOD");
  const [allergySubstance, setAllergySubstance] = useState("");
  const [allergyReaction, setAllergyReaction] = useState("");

  const [notes, setNotes] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(normalizeCaregiverQuery(caregiverQuery)), 300);
    return () => clearTimeout(t);
  }, [caregiverQuery]);

  const search = useQuery({
    queryKey: ["caregiver-search", debouncedQ],
    queryFn: () => searchCaregivers(debouncedQ),
    enabled: !!session && canSearchCaregiver(debouncedQ) && !selectedCaregiver,
  });

  const catalogQuery = useQuery({
    queryKey: ["clinical-catalog"],
    queryFn: () => listClinicalCatalog(),
    enabled: !!session,
    staleTime: 60_000,
  });

  const catalog = catalogQuery.data ?? [];

  const catalogByCategory = useMemo(() => {
    const map = new Map<ClinicalCatalogCategory, typeof catalog>();
    for (const item of catalog) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return map;
  }, [catalog]);

  function pickCaregiver(c: CaregiverSummary) {
    setSelectedCaregiver(c);
    setCaregiverEmail(c.email);
    setCaregiverQuery("");
  }

  function clearCaregiver() {
    setSelectedCaregiver(null);
    setCaregiverEmail("");
  }

  function addAllergy() {
    const substance = allergySubstance.trim();
    if (!substance) return;
    const exists = allergies.some(
      (a) =>
        a.allergyType === allergyType &&
        a.substance.trim().toLowerCase() === substance.toLowerCase(),
    );
    if (exists) {
      toast.error("Essa alergia já está na lista.");
      return;
    }
    setAllergies((prev) => [
      ...prev,
      {
        allergyType,
        substance,
        reactionNotes: allergyReaction.trim() || undefined,
      },
    ]);
    setAllergySubstance("");
    setAllergyReaction("");
  }

  function removeAllergy(index: number) {
    setAllergies((prev) => prev.filter((_, i) => i !== index));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (diagnosisConfirmed && !diagnosisDate) {
      toast.error("Informe a data do diagnóstico quando ele estiver confirmado.");
      return;
    }

    setPending(true);
    try {
      const email = caregiverEmail.trim().toLowerCase();
      const clinicalTraits: ClinicalTraitBody[] = [...selectedTraitCodes].map((code) => {
        const item = catalog.find((c) => c.code === code);
        return { catalogCode: code, category: item?.category };
      });

      const created = await createPatient({
        fullName: fullName.trim(),
        birthDate,
        sex,
        municipality: trimOrOmit(municipality),
        emergencyContactName: trimOrOmit(emergencyContactName),
        emergencyContactPhone: trimOrOmit(emergencyContactPhone),
        emergencyContactRelation: trimOrOmit(emergencyContactRelation),
        emergencyContactEmail: trimOrOmit(emergencyContactEmail),
        notes: trimOrOmit(notes),
        caregiverEmail: email,
        clinicalProfile: {
          diagnosisConfirmed,
          diagnosisDate: diagnosisDate || null,
          autismSupportLevel: supportLevel,
        },
        clinicalTraits,
        allergies,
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
        subtitle="Cadastre a identificação e o cuidador. Os demais campos são opcionais — o cuidador completa o restante no app."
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
          title="Identificação"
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

        <SectionCard
          title="Município e emergência"
          description="Opcional. Campos vazios usam placeholders no backend."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field
                label="Município"
                value={municipality}
                onChange={(e) => setMunicipality(e.target.value)}
                placeholder="Cidade / município"
              />
            </div>
            <Field
              label="Contato de emergência"
              value={emergencyContactName}
              onChange={(e) => setEmergencyContactName(e.target.value)}
              placeholder="Nome"
            />
            <Field
              label="Telefone de emergência"
              value={emergencyContactPhone}
              onChange={(e) => setEmergencyContactPhone(e.target.value)}
              placeholder="Somente números ou com máscara"
            />
            <Field
              label="E-mail de emergência"
              type="email"
              value={emergencyContactEmail}
              onChange={(e) => setEmergencyContactEmail(e.target.value)}
              placeholder="aviso@exemplo.com"
            />
            <div className="sm:col-span-2">
              <Field
                label="Parentesco / relação"
                value={emergencyContactRelation}
                onChange={(e) => setEmergencyContactRelation(e.target.value)}
                placeholder="Ex: mãe, avó…"
              />
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Perfil clínico"
          description="Opcional. Diagnóstico e nível de suporte TEA."
        >
          <div className="space-y-4">
            <label className="flex items-center gap-2.5 text-sm font-medium text-text-strong">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={diagnosisConfirmed}
                onChange={(e) => setDiagnosisConfirmed(e.target.checked)}
              />
              Diagnóstico confirmado
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <SoftDateField
                label="Data do diagnóstico"
                value={diagnosisDate}
                onChange={setDiagnosisDate}
                required={diagnosisConfirmed}
              />
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-text-strong">Nível de suporte TEA</span>
                <SoftSelect
                  aria-label="Nível de suporte TEA"
                  value={supportLevel}
                  onChange={(v) => setSupportLevel(v as AutismSupportLevel)}
                  options={(Object.keys(SUPPORT_LEVEL_LABEL) as AutismSupportLevel[]).map(
                    (level) => ({
                      value: level,
                      label: SUPPORT_LEVEL_LABEL[level],
                    }),
                  )}
                />
              </label>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Traços clínicos"
          description="Opcional. Selecione itens do catálogo; o cuidador pode complementar no app."
        >
          {catalogQuery.isLoading ? (
            <p className="text-sm text-muted">Carregando catálogo…</p>
          ) : catalog.length === 0 ? (
            <p className="text-sm text-muted">Catálogo clínico indisponível no momento.</p>
          ) : (
            <div className="space-y-4">
              {CLINICAL_CATEGORY_ORDER.map((category) => {
                const items = catalogByCategory.get(category) ?? [];
                if (items.length === 0) return null;
                return (
                  <label key={category} className="block space-y-1.5">
                    <span className="text-sm font-medium text-text-strong">
                      {CLINICAL_CATEGORY_LABEL[category]}
                    </span>
                    <p className="text-xs text-muted">{CLINICAL_CATEGORY_HINT[category]}</p>
                    <SoftMultiSelect
                      aria-label={CLINICAL_CATEGORY_LABEL[category]}
                      placeholder={`Selecionar ${CLINICAL_CATEGORY_LABEL[category].toLowerCase()}`}
                      searchPlaceholder="Buscar no catálogo…"
                      values={items
                        .filter((item) => selectedTraitCodes.has(item.code))
                        .map((item) => item.code)}
                      onChange={(next) => {
                        setSelectedTraitCodes((prev) => {
                          const updated = new Set(prev);
                          for (const item of items) updated.delete(item.code);
                          for (const code of next) updated.add(code);
                          return updated;
                        });
                      }}
                      options={items.map((item) => ({
                        value: item.code,
                        label: item.name,
                        description: item.description ?? undefined,
                      }))}
                    />
                  </label>
                );
              })}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Alergias"
          description="Opcional. Medicamentos, alimentos e outras sensibilidades."
        >
          {allergies.length === 0 ? (
            <p className="mb-3 text-sm text-muted">Nenhuma alergia adicionada.</p>
          ) : (
            <ul className="mb-4 space-y-2">
              {allergies.map((a, index) => (
                <li
                  key={`${a.allergyType}-${a.substance}-${index}`}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-2xl border border-line/80 bg-soft/60 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-text-strong">
                      {a.substance}
                      <span className="ml-2 text-xs font-medium text-muted">
                        {ALLERGY_TYPE_LABEL[a.allergyType]}
                      </span>
                    </p>
                    {a.reactionNotes ? (
                      <p className="mt-0.5 text-sm text-muted">{a.reactionNotes}</p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="rounded-full p-2 text-muted transition hover:bg-danger-soft hover:text-danger"
                    onClick={() => removeAllergy(index)}
                    aria-label={`Remover alergia ${a.substance}`}
                  >
                    <X size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="grid gap-3 sm:grid-cols-[10rem_1fr_1fr_auto]">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-text-strong">Tipo</span>
              <SoftSelect
                aria-label="Tipo de alergia"
                value={allergyType}
                onChange={(v) => setAllergyType(v as AllergyType)}
                options={ALLERGY_TYPES.map((t) => ({
                  value: t,
                  label: ALLERGY_TYPE_LABEL[t],
                }))}
              />
            </label>
            <Field
              label="Substância"
              value={allergySubstance}
              onChange={(e) => setAllergySubstance(e.target.value)}
              placeholder="Ex: amendoim, dipirona…"
            />
            <Field
              label="Reação (opcional)"
              value={allergyReaction}
              onChange={(e) => setAllergyReaction(e.target.value)}
              placeholder="Ex: urticária"
            />
            <div className="flex items-end">
              <Button
                type="button"
                variant="secondary"
                onClick={addAllergy}
                disabled={!allergySubstance.trim()}
              >
                <Plus size={16} />
                Adicionar
              </Button>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Notas" description="Opcional. Observações gerais da ficha.">
          <textarea
            className="min-h-28 w-full rounded-2xl border border-input-border bg-input-bg px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Observações relevantes…"
          />
        </SectionCard>

        <p className="text-sm text-muted">
          Campos opcionais em branco ficam com placeholders no sistema. O cuidador completa o restante
          no aplicativo.
        </p>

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
