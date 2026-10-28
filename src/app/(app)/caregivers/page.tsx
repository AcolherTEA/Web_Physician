"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { FormEvent, useState } from "react";

import {
  Avatar,
  Button,
  EmptyState,
  ErrorText,
  PageHeader,
  SearchField,
} from "@/components/ui";
import { authErrorMessage } from "@/lib/api/client";
import { searchCaregivers } from "@/lib/api/patients";
import { useAuthStore } from "@/stores/auth-store";

export default function CaregiversPage() {
  const session = useAuthStore((s) => s.session);
  const [q, setQ] = useState("");
  const [submitted, setSubmitted] = useState("");

  const query = useQuery({
    queryKey: ["caregivers", submitted],
    queryFn: () => searchCaregivers(submitted),
    enabled: !!session && !!submitted,
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = q.trim();
    const digits = trimmed.replace(/\D/g, "");
    setSubmitted(
      digits.length === 11 && /^[\d.\-\s]+$/.test(trimmed) ? digits : trimmed,
    );
  }

  return (
    <div>
      <PageHeader
        title="Cuidadores"
        display
        subtitle="Busque por e-mail, CPF ou trecho do nome."
      />
      <form className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center" onSubmit={onSubmit}>
        <SearchField
          placeholder="Nome, e-mail ou CPF (com ou sem pontuação)"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Buscar cuidadores"
        />
        <Button type="submit" variant="secondary">
          Buscar
        </Button>
      </form>

      {!submitted ? (
        <EmptyState>Digite um termo para localizar cuidadores.</EmptyState>
      ) : query.isLoading ? (
        <p className="text-sm text-muted">Buscando…</p>
      ) : query.error ? (
        <ErrorText>{authErrorMessage(query.error)}</ErrorText>
      ) : !(query.data?.length) ? (
        <EmptyState>Nenhum cuidador encontrado.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {query.data.map((c) => (
            <li key={c.userId}>
              <Link
                href={`/caregivers/${c.userId}`}
                className="flex items-center gap-3 rounded-2xl border border-line bg-card p-4 shadow-[var(--shadow-card)] transition hover:border-primary/40"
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
