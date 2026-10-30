"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { QueryErrorState, Skeleton } from "@/components/skeleton";
import {
  Avatar,
  Button,
  EmptyState,
  Field,
  PageHeader,
} from "@/components/ui";
import { authErrorMessage } from "@/lib/api/client";
import { searchCaregivers } from "@/lib/api/patients";
import { useAuthStore } from "@/stores/auth-store";

function formatCpfInput(raw: string) {
  const digits = raw.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

export default function CaregiversPage() {
  const session = useAuthStore((s) => s.session);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [cpf, setCpf] = useState("");
  const [debounced, setDebounced] = useState({ name: "", email: "", cpf: "" });

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebounced({
        name: name.trim(),
        email: email.trim(),
        cpf: cpf.replace(/\D/g, ""),
      });
    }, 300);
    return () => window.clearTimeout(handle);
  }, [name, email, cpf]);

  const canSearch = useMemo(() => {
    if (debounced.name.length >= 2) return true;
    if (debounced.email.length >= 2) return true;
    if (debounced.cpf.length >= 3) return true;
    return false;
  }, [debounced]);

  const query = useQuery({
    queryKey: ["caregivers", debounced.name, debounced.email, debounced.cpf],
    queryFn: () =>
      searchCaregivers({
        name: debounced.name || undefined,
        email: debounced.email || undefined,
        cpf: debounced.cpf || undefined,
      }),
    enabled: !!session && canSearch,
  });

  function clearFilters() {
    setName("");
    setEmail("");
    setCpf("");
    setDebounced({ name: "", email: "", cpf: "" });
  }

  const hasAnyInput = name.trim() || email.trim() || cpf.replace(/\D/g, "");

  return (
    <div>
      <PageHeader
        title="Cuidadores"
        display
        subtitle="Filtre por nome, CPF ou e-mail — os resultados atualizam enquanto você digita."
        actions={
          hasAnyInput ? (
            <Button type="button" variant="ghost" onClick={clearFilters}>
              Limpar
            </Button>
          ) : null
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Field
          label="Nome"
          placeholder="Ex.: Maria"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
        />
        <Field
          label="CPF"
          placeholder="000.000.000-00"
          value={cpf}
          onChange={(e) => setCpf(formatCpfInput(e.target.value))}
          inputMode="numeric"
          autoComplete="off"
        />
        <Field
          label="E-mail"
          placeholder="cuidador@email.com"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="off"
        />
      </div>

      {!canSearch ? (
        <EmptyState>
          Digite pelo menos 2 letras no nome ou e-mail, ou 3 dígitos do CPF.
        </EmptyState>
      ) : query.isLoading || query.isFetching ? (
        <div className="space-y-3" role="status" aria-label="Buscando cuidadores">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-[4.25rem] w-full rounded-[1.25rem]" />
          ))}
        </div>
      ) : query.error ? (
        <QueryErrorState
          message={authErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : !(query.data?.length) ? (
        <EmptyState>Nenhum cuidador encontrado com esses filtros.</EmptyState>
      ) : (
        <ul className={`space-y-3 transition ${query.isFetching ? "opacity-70" : ""}`}>
          {query.data.map((c) => (
            <li key={c.userId}>
              <Link
                href={`/caregivers/${c.userId}`}
                className="flex items-center gap-3 rounded-[1.25rem] border border-line/80 bg-card p-4 shadow-[var(--shadow-soft)] transition duration-200 hover:border-primary/30 hover:shadow-[var(--shadow-card)]"
              >
                <Avatar name={c.fullName} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-text-strong">{c.fullName}</p>
                  <p className="text-xs text-muted">
                    {c.email}
                    {c.cpfMasked ? ` · CPF ${c.cpfMasked}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-xs font-semibold text-muted">
                  {c.patientCount} paciente{c.patientCount === 1 ? "" : "s"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
