"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useParams } from "next/navigation";
import { FormEvent, useMemo, useState } from "react";

import { SoftDateField } from "@/components/soft-date-field";
import { PageSkeleton, QueryErrorState, Skeleton } from "@/components/skeleton";
import { useToast } from "@/components/toast";
import { Button, Field, PageHeader, SectionCard, SoftMultiSelect, SoftSelect } from "@/components/ui";
import { friendlyError } from "@/lib/api/client";
import {
  listClinicalCatalog,
  updatePatient,
  type AllergyBody,
  type ClinicalTraitBody,
  getPatient,
  type PatientDetail,
} from "@/lib/api/patients";
import {
  ALLERGY_TYPE_LABEL,
  ALLERGY_TYPES,
  CLINICAL_CATEGORY_CUSTOM_LABEL,
  CLINICAL_CATEGORY_HINT,
  CLINICAL_CATEGORY_LABEL,
  CLINICAL_CATEGORY_ORDER,
  SUPPORT_LEVEL_LABEL,
  type AllergyType,
  type AutismSupportLevel,
  type ClinicalCatalogCategory,
} from "@/lib/clinical-labels";
import { useAuthStore } from "@/stores/auth-store";

type CustomTrait = {
  key: string;
  category: ClinicalCatalogCategory;
  label: string;
};

const PLACEHOLDERS = new Set(["a definir", "pendente", "a_definir", "00000000000"]);

function cleanPlaceholder(value?: string | null) {
  if (!value?.trim()) return "";
  if (PLACEHOLDERS.has(value.trim().toLowerCase())) return "";
  return value.trim();
}

function initialClinicalState(p: PatientDetail) {
  const codes = new Set<string>();
  const customs: CustomTrait[] = [];
  for (const t of p.clinicalTraits ?? []) {
    if (t.catalogCode) {
      codes.add(t.catalogCode);
    } else if (t.customLabel && t.category) {
      customs.push({
        key: `custom:${t.category}:${t.customLabel.trim().toLowerCase()}`,
        category: t.category,
        label: t.customLabel.trim(),
      });
    }
  }
  return {
    diagnosisConfirmed: !!p.clinicalProfile?.diagnosisConfirmed,
    diagnosisDate: p.clinicalProfile?.diagnosisDate ?? "",
    supportLevel: (p.clinicalProfile?.autismSupportLevel ?? "NOT_INFORMED") as AutismSupportLevel,
    notes: p.notes ?? "",
    selectedTraitCodes: codes,
    customTraits: customs,
    allergies: (p.allergies ?? []).map((a) => ({
      allergyType: a.allergyType,
      substance: a.substance,
      reactionNotes: a.reactionNotes,
      observedFrom: a.observedFrom,
    })),
  };
}

function PatientClinicalForm({
  patient,
  patientId,
  catalog,
  catalogLoading,
}: {
  patient: PatientDetail;
  patientId: string;
  catalog: Awaited<ReturnType<typeof listClinicalCatalog>>;
  catalogLoading: boolean;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const init = initialClinicalState(patient);

  const [diagnosisConfirmed, setDiagnosisConfirmed] = useState(init.diagnosisConfirmed);
  const [diagnosisDate, setDiagnosisDate] = useState(init.diagnosisDate);
  const [supportLevel, setSupportLevel] = useState<AutismSupportLevel>(init.supportLevel);
  const [notes, setNotes] = useState(init.notes);
  const [selectedTraitCodes, setSelectedTraitCodes] = useState(init.selectedTraitCodes);
  const [customTraits, setCustomTraits] = useState(init.customTraits);
  const [customDraft, setCustomDraft] = useState<Partial<Record<ClinicalCatalogCategory, string>>>(
    {},
  );
  const [allergies, setAllergies] = useState<AllergyBody[]>(init.allergies);
  const [allergyType, setAllergyType] = useState<AllergyType>("FOOD");
  const [allergySubstance, setAllergySubstance] = useState("");
  const [allergyReaction, setAllergyReaction] = useState("");

  const catalogByCategory = useMemo(() => {
    const map = new Map<ClinicalCatalogCategory, typeof catalog>();
    for (const item of catalog) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return map;
  }, [catalog]);

  function addCustomTrait(category: ClinicalCatalogCategory) {
    const label = (customDraft[category] ?? "").trim();
    if (!label) return;
    const key = `custom:${category}:${label.toLowerCase()}`;
    setCustomTraits((prev) => {
      if (prev.some((t) => t.key === key)) return prev;
      return [...prev, { key, category, label }];
    });
    setCustomDraft((prev) => ({ ...prev, [category]: "" }));
  }

  function removeCustomTrait(key: string) {
    setCustomTraits((prev) => prev.filter((t) => t.key !== key));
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

  const save = useMutation({
    mutationFn: async () => {
      if (diagnosisConfirmed && !diagnosisDate) {
        throw new Error("Informe a data do diagnóstico quando ele estiver confirmado.");
      }

      const traits: ClinicalTraitBody[] = [
        ...[...selectedTraitCodes].map((code) => {
          const item = catalog.find((c) => c.code === code);
          return { catalogCode: code, category: item?.category };
        }),
        ...customTraits.map((t) => ({
          category: t.category,
          customLabel: t.label,
        })),
      ];

      return updatePatient(patientId, {
        fullName: patient.fullName,
        birthDate: patient.birthDate,
        municipality: cleanPlaceholder(patient.municipality) || "A definir",
        sex: patient.sex || "NOT_INFORMED",
        emergencyContactName: cleanPlaceholder(patient.emergencyContactName) || "A definir",
        emergencyContactPhone: cleanPlaceholder(patient.emergencyContactPhone) || "00000000000",
        emergencyContactRelation: patient.emergencyContactRelation || undefined,
        emergencyContactEmail: patient.emergencyContactEmail || undefined,
        notes: notes.trim() || undefined,
        clinicalProfile: {
          diagnosisConfirmed,
          diagnosisDate: diagnosisDate || null,
          autismSupportLevel: supportLevel,
        },
        clinicalTraits: traits,
        allergies,
      });
    },
    onSuccess: async () => {
      toast.success("Perfil clínico salvo.");
      await queryClient.invalidateQueries({ queryKey: ["patient", patientId] });
      await queryClient.invalidateQueries({ queryKey: ["patients"] });
    },
    onError: (err) => toast.error(friendlyError(err)),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <div>
      <PageHeader
        title="Perfil clínico"
        subtitle="Diagnóstico, características clínicas, alergias e observações."
      />

      <form className="space-y-5" onSubmit={onSubmit}>
        <SectionCard
          title="Diagnóstico TEA"
          description="Confirmação do laudo, data e nível de suporte."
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
                  options={(Object.keys(SUPPORT_LEVEL_LABEL) as AutismSupportLevel[]).map((level) => ({
                    value: level,
                    label: SUPPORT_LEVEL_LABEL[level],
                  }))}
                />
              </label>
            </div>
          </div>
        </SectionCard>

        {CLINICAL_CATEGORY_ORDER.map((category) => {
          const items = catalogByCategory.get(category) ?? [];
          const customs = customTraits.filter((t) => t.category === category);
          return (
            <SectionCard
              key={category}
              title={CLINICAL_CATEGORY_LABEL[category]}
              description={CLINICAL_CATEGORY_HINT[category]}
            >
              {catalogLoading ? (
                <Skeleton className="h-11 w-full rounded-full" />
              ) : items.length === 0 ? (
                <p className="text-sm text-muted">Nenhum item no catálogo nesta categoria.</p>
              ) : (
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
              )}

              {customs.length > 0 ? (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {customs.map((t) => (
                    <li
                      key={t.key}
                      className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary-soft px-3 py-1.5 text-sm font-medium text-primary-dark"
                    >
                      {t.label}
                      <button
                        type="button"
                        className="rounded-full p-0.5 hover:bg-primary/15"
                        onClick={() => removeCustomTrait(t.key)}
                        aria-label={`Remover ${t.label}`}
                      >
                        <X size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <Field
                    label={CLINICAL_CATEGORY_CUSTOM_LABEL[category]}
                    value={customDraft[category] ?? ""}
                    onChange={(e) =>
                      setCustomDraft((prev) => ({ ...prev, [category]: e.target.value }))
                    }
                    placeholder="Descreva e adicione"
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  className="shrink-0"
                  onClick={() => addCustomTrait(category)}
                  disabled={!(customDraft[category] ?? "").trim()}
                >
                  <Plus size={16} />
                  Adicionar
                </Button>
              </div>
            </SectionCard>
          );
        })}

        <SectionCard
          title="Alergias"
          description="Medicamentos, alimentos, ambientais e outras sensibilidades."
        >
          {allergies.length === 0 ? (
            <p className="mb-3 text-sm text-muted">Nenhuma alergia registrada.</p>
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

        <SectionCard title="Observações" description="Notas gerais da ficha clínica.">
          <textarea
            className="min-h-32 w-full rounded-2xl border border-input-border bg-input-bg px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Observações clínicas relevantes…"
          />
        </SectionCard>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Salvando…" : "Salvar perfil clínico"}
          </Button>
        </div>
      </form>
    </div>
  );
}

export default function PatientClinicalPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);

  const query = useQuery({
    queryKey: ["patient", patientId],
    queryFn: () => getPatient(patientId),
    enabled: !!session && !!patientId,
  });

  const catalogQuery = useQuery({
    queryKey: ["clinical-catalog"],
    queryFn: () => listClinicalCatalog(),
    enabled: !!session,
    staleTime: 60_000,
  });

  if (query.isLoading) {
    return <PageSkeleton variant="form" />;
  }

  if (query.error) {
    return (
      <QueryErrorState
        message={friendlyError(query.error)}
        onRetry={() => void query.refetch()}
      />
    );
  }

  const patient = query.data;
  if (!patient) {
    return <PageSkeleton variant="form" />;
  }

  return (
    <PatientClinicalForm
      key={`${patientId}-${query.dataUpdatedAt}`}
      patient={patient}
      patientId={patientId}
      catalog={catalogQuery.data ?? []}
      catalogLoading={catalogQuery.isLoading}
    />
  );
}
