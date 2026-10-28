"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import { Button, ErrorText, Field, PageHeader } from "@/components/ui";
import { apiFetch, authErrorMessage } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";

type PatientDetail = {
  id: string;
  fullName: string;
  birthDate: string;
  municipality?: string | null;
  sex?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  emergencyContactRelation?: string | null;
  notes?: string | null;
  clinicalProfile?: {
    diagnosisConfirmed?: boolean;
    diagnosisDate?: string | null;
    autismSupportLevel?: string | null;
  } | null;
  clinicalTraits?: unknown[];
  allergies?: unknown[];
};

export default function PatientClinicalPage() {
  const params = useParams<{ id: string }>();
  const patientId = params.id;
  const session = useAuthStore((s) => s.session);
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [diagnosisConfirmed, setDiagnosisConfirmed] = useState(false);
  const [diagnosisDate, setDiagnosisDate] = useState("");
  const [supportLevel, setSupportLevel] = useState("NOT_INFORMED");
  const [notes, setNotes] = useState("");

  const query = useQuery({
    queryKey: ["patient", patientId],
    queryFn: () => apiFetch<PatientDetail>(`/api/v1/patients/${patientId}`),
    enabled: !!session && !!patientId,
  });

  useEffect(() => {
    const p = query.data;
    if (!p) return;
    setDiagnosisConfirmed(!!p.clinicalProfile?.diagnosisConfirmed);
    setDiagnosisDate(p.clinicalProfile?.diagnosisDate ?? "");
    setSupportLevel(p.clinicalProfile?.autismSupportLevel ?? "NOT_INFORMED");
    setNotes(p.notes ?? "");
  }, [query.data]);

  const save = useMutation({
    mutationFn: async () => {
      const p = query.data;
      if (!p) throw new Error("Paciente não carregado");
      return apiFetch(`/api/v1/patients/${patientId}`, {
        method: "PUT",
        body: JSON.stringify({
          fullName: p.fullName,
          birthDate: p.birthDate,
          municipality: p.municipality || "A definir",
          sex: p.sex || "NOT_INFORMED",
          emergencyContactName: p.emergencyContactName || "A definir",
          emergencyContactPhone: p.emergencyContactPhone || "00000000000",
          emergencyContactRelation: p.emergencyContactRelation || undefined,
          notes: notes.trim() || undefined,
          clinicalProfile: {
            diagnosisConfirmed,
            diagnosisDate: diagnosisDate || null,
            autismSupportLevel: supportLevel,
          },
          clinicalTraits: p.clinicalTraits ?? [],
          allergies: p.allergies ?? [],
        }),
      });
    },
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["patient", patientId] });
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <div>
      <PageHeader
        title="Perfil clínico"
        subtitle="Diagnóstico e nível de suporte."
        actions={
          <Link href={`/patients/${patientId}`}>
            <Button type="button" variant="secondary">
              Voltar à ficha
            </Button>
          </Link>
        }
      />
      <form className="space-y-4 rounded-2xl border border-line bg-card shadow-[var(--shadow-card)] p-5" onSubmit={onSubmit}>
        <label className="flex items-center gap-2 text-sm font-medium text-text-strong">
          <input
            type="checkbox"
            checked={diagnosisConfirmed}
            onChange={(e) => setDiagnosisConfirmed(e.target.checked)}
          />
          Diagnóstico confirmado
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Data do diagnóstico"
            type="date"
            value={diagnosisDate}
            onChange={(e) => setDiagnosisDate(e.target.value)}
          />
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-text-strong">Nível de suporte TEA</span>
            <select
              className="w-full rounded-xl border border-input-border bg-input-bg px-3 py-2.5 text-sm"
              value={supportLevel}
              onChange={(e) => setSupportLevel(e.target.value)}
            >
              <option value="LEVEL_1">Nível 1</option>
              <option value="LEVEL_2">Nível 2</option>
              <option value="LEVEL_3">Nível 3</option>
              <option value="NOT_INFORMED">Não informado</option>
            </select>
          </label>
        </div>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-text-strong">Notas</span>
          <textarea
            className="min-h-32 w-full rounded-xl border border-input-border bg-input-bg px-3 py-2.5 text-sm outline-none focus:border-primary"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Salvando…" : "Salvar clínico"}
        </Button>
      </form>
    </div>
  );
}
