"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useParams } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { SoftDateField } from "@/components/soft-date-field";
import { PageSkeleton, QueryErrorState } from "@/components/skeleton";
import { useToast } from "@/components/toast";
import { Button, Field, PageHeader, SectionCard, SoftSelect } from "@/components/ui";
import { friendlyError } from "@/lib/api/client";
import {
  listClinicalCatalog,
  updatePatient,
  type AllergyBody,
  type ClinicalTraitBody,
  getPatient,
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

export default function PatientClinicalPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);
  const queryClient = useQueryClient();
  const toast = useToast();

  const [diagnosisConfirmed, setDiagnosisConfirmed] = useState(false);
  const [diagnosisDate, setDiagnosisDate] = useState("");
  const [supportLevel, setSupportLevel] = useState<AutismSupportLevel>("NOT_INFORMED");
  const [notes, setNotes] = useState("");
  const [selectedTraitCodes, setSelectedTraitCodes] = useState<Set<string>>(new Set());
  const [customTraits, setCustomTraits] = useState<CustomTrait[]>([]);
  const [customDraft, setCustomDraft] = useState<Partial<Record<ClinicalCatalogCategory, string>>>(
    {},
  );
  const [allergies, setAllergies] = useState<AllergyBody[]>([]);
  const [allergyType, setAllergyType] = useState<AllergyType>("FOOD");
  const [allergySubstance, setAllergySubstance] = useState("");
  const [allergyReaction, setAllergyReaction] = useState("");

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

  useEffect(() => {
    const p = query.data;
    if (!p) return;
    setDiagnosisConfirmed(!!p.clinicalProfile?.diagnosisConfirmed);
    setDiagnosisDate(p.clinicalProfile?.diagnosisDate ?? "");
    setSupportLevel(p.clinicalProfile?.autismSupportLevel ?? "NOT_INFORMED");
    setNotes(p.notes ?? "");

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
    setSelectedTraitCodes(codes);
    setCustomTraits(customs);
    setAllergies(
      (p.allergies ?? []).map((a) => ({
        allergyType: a.allergyType,
        substance: a.substance,
        reactionNotes: a.reactionNotes,
        observedFrom: a.observedFrom,
      })),
    );
  }, [query.data]);

  const catalogByCategory = useMemo(() => {
    const map = new Map<ClinicalCatalogCategory, typeof catalogQuery.data>();
    for (const item of catalogQuery.data ?? []) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return map;
  }, [catalogQuery.data]);

  function toggleTraitCode(code: string) {
    setSelectedTraitCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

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
      const p = query.data;
      if (!p) throw new Error("Paciente não carregado");
      if (diagnosisConfirmed && !diagnosisDate) {
        throw new Error("Informe a data do diagnóstico quando ele estiver confirmado.");
      }

      const traits: ClinicalTraitBody[] = [
        ...[...selectedTraitCodes].map((code) => {
          const item = (catalogQuery.data ?? []).find((c) => c.code === code);
          return { catalogCode: code, category: item?.category };
        }),
        ...customTraits.map((t) => ({
          category: t.category,
          customLabel: t.label,
        })),
      ];

      return updatePatient(patientId, {
        fullName: p.fullName,
        birthDate: p.birthDate,
        municipality: cleanPlaceholder(p.municipality) || "A definir",
        sex: p.sex || "NOT_INFORMED",
        emergencyContactName: cleanPlaceholder(p.emergencyContactName) || "A definir",
        emergencyContactPhone: cleanPlaceholder(p.emergencyContactPhone) || "00000000000",
        emergencyContactRelation: p.emergencyContactRelation || undefined,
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
              {catalogQuery.isLoading ? (
                <p className="text-sm text-muted">Carregando catálogo…</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {items.map((item) => {
                    const on = selectedTraitCodes.has(item.code);
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => toggleTraitCode(item.code)}
                        className={`rounded-full border px-3.5 py-2 text-sm font-semibold transition duration-150 ${
                          on
                            ? "border-primary bg-primary text-on-primary shadow-[var(--shadow-soft)]"
                            : "border-line bg-card text-text-strong hover:border-primary/40"
                        }`}
                        title={item.description ?? undefined}
                      >
                        {item.name}
                      </button>
                    );
                  })}
                  {items.length === 0 ? (
                    <p className="text-sm text-muted">Nenhum item no catálogo nesta categoria.</p>
                  ) : null}
                </div>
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
