"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import { Button, ErrorText, Field, PageHeader } from "@/components/ui";
import { authErrorMessage } from "@/lib/api/client";
import { createPatient, searchCaregivers } from "@/lib/api/patients";
import type { CaregiverSummary, PatientSummary } from "@/lib/api/types";
import { useAuthStore } from "@/stores/auth-store";

type Checklist = {
  patient: PatientSummary;
  caregiverEmail: string;
  linkedExisting: boolean;
};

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
  const [checklist, setChecklist] = useState<Checklist | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(caregiverQuery.trim()), 300);
    return () => clearTimeout(t);
  }, [caregiverQuery]);

  const search = useQuery({
    queryKey: ["caregiver-search", debouncedQ],
    queryFn: () => searchCaregivers(debouncedQ),
    enabled: !!session && debouncedQ.length >= 2 && !selectedCaregiver,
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
      setChecklist({
        patient: created,
        caregiverEmail: email,
        linkedExisting: !!selectedCaregiver || created.profileStatus === "COMPLETE",
      });
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (checklist) {
    const id = checklist.patient.id;
    return (
      <div className="max-w-xl space-y-4">
        <PageHeader
          title="Paciente criado"
          subtitle={`${checklist.patient.fullName} · código ${checklist.patient.code}`}
        />
        <section className="rounded-2xl border border-line bg-card shadow-[var(--shadow-card)] p-5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted">Próximos passos</h2>
          <ul className="mt-3 space-y-3 text-sm">
            <li className="flex gap-2">
              <span className="text-primary">✓</span>
              <span>
                Cadastro da criança concluído
                {checklist.linkedExisting
                  ? ` — cuidador ${checklist.caregiverEmail} vinculado.`
                  : ` — convite enviado para ${checklist.caregiverEmail}.`}
              </span>
            </li>
            <li className="flex gap-2">
              <span className="text-muted">1.</span>
              <Link className="text-primary underline" href={`/patients/${id}/clinical`}>
                Completar perfil clínico
              </Link>
            </li>
            <li className="flex gap-2">
              <span className="text-muted">2.</span>
              <Link className="text-primary underline" href={`/patients/${id}/medications`}>
                Prescrever medicações (se houver)
              </Link>
            </li>
            <li className="flex gap-2">
              <span className="text-muted">3.</span>
              <Link className="text-primary underline" href={`/patients/${id}#convite`}>
                Revisar convite / vínculo do cuidador
              </Link>
            </li>
            <li className="flex gap-2">
              <span className="text-muted">4.</span>
              <Link className="text-primary underline" href={`/patients/${id}/analysis`}>
                Abrir análises quando houver diário
              </Link>
            </li>
          </ul>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href={`/patients/${id}`}>
              <Button type="button">Ir para a ficha</Button>
            </Link>
            <Button type="button" variant="secondary" onClick={() => router.push("/patients")}>
              Lista de pacientes
            </Button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-xl">
      <PageHeader
        title="Novo paciente"
        subtitle="Busque um cuidador já cadastrado ou informe o e-mail para convite."
      />
      <form className="space-y-4 rounded-2xl border border-line bg-card shadow-[var(--shadow-card)] p-5" onSubmit={(e) => void onSubmit(e)}>
        <Field label="Nome da criança" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        <Field label="Data de nascimento" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} required />
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-text-strong">Sexo</span>
          <select
            className="w-full rounded-xl border border-input-border bg-input-bg px-3 py-2.5 text-sm"
            value={sex}
            onChange={(e) => setSex(e.target.value)}
          >
            <option value="FEMALE">Feminino</option>
            <option value="MALE">Masculino</option>
            <option value="INTERSEX">Intersexo</option>
            <option value="NOT_INFORMED">Prefiro não informar</option>
          </select>
        </label>

        <div className="space-y-2 border-t border-line pt-4">
          <p className="text-sm font-medium text-text-strong">Cuidador</p>
          {selectedCaregiver ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-soft px-3 py-2 text-sm">
              <div>
                <p className="font-medium text-text-strong">{selectedCaregiver.fullName}</p>
                <p className="text-xs text-muted">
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
            <>
              <Field
                label="Buscar cuidador (nome, e-mail ou código)"
                value={caregiverQuery}
                onChange={(e) => setCaregiverQuery(e.target.value)}
                placeholder="Digite ao menos 2 caracteres"
              />
              {debouncedQ.length >= 2 ? (
                <div className="max-h-48 overflow-auto rounded-xl border border-line">
                  {search.isLoading ? (
                    <p className="px-3 py-2 text-sm text-muted">Buscando…</p>
                  ) : (search.data ?? []).length === 0 ? (
                    <p className="px-3 py-2 text-sm text-muted">Nenhum cuidador encontrado.</p>
                  ) : (
                    <ul>
                      {(search.data ?? []).map((c) => (
                        <li key={c.userId}>
                          <button
                            type="button"
                            className="flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-soft"
                            onClick={() => pickCaregiver(c)}
                          >
                            <span className="font-medium text-text-strong">{c.fullName}</span>
                            <span className="text-xs text-muted">
                              {c.email}
                              {c.code ? ` · ${c.code}` : ""}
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
              />
            </>
          )}
        </div>

        <ErrorText>{error}</ErrorText>
        <div className="flex gap-2">
          <Button type="submit" disabled={pending || !caregiverEmail.trim()}>
            {pending ? "Salvando…" : "Cadastrar"}
          </Button>
          <Button type="button" variant="secondary" onClick={() => router.back()}>
            Cancelar
          </Button>
        </div>
      </form>
    </div>
  );
}
