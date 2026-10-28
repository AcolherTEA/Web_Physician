"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from "react";

import { PatientEntryModal } from "@/components/patient-entry-modal";
import {
  Avatar,
  Button,
  EmptyState,
  ErrorText,
  PageHeader,
  SearchField,
  StatusBadge,
} from "@/components/ui";
import { authErrorMessage } from "@/lib/api/client";
import { listPatients } from "@/lib/api/patients";
import { useAuthStore } from "@/stores/auth-store";
import type { PatientEntryTarget } from "@/components/patient-entry-modal";

function PatientsContent() {
  const session = useAuthStore((s) => s.session);
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const urlQ = searchParams.get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  const [submitted, setSubmitted] = useState(urlQ);
  const skipUrlSync = useRef(false);
  const [selected, setSelected] = useState<PatientEntryTarget | null>(null);

  useEffect(() => {
    if (skipUrlSync.current) {
      skipUrlSync.current = false;
      return;
    }
    setQ(urlQ);
    setSubmitted(urlQ);
  }, [urlQ]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const next = q.trim();
      if (next === submitted) return;
      setSubmitted(next);
      skipUrlSync.current = true;
      const params = new URLSearchParams();
      if (next) params.set("q", next);
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, 300);
    return () => window.clearTimeout(handle);
  }, [q, submitted, pathname, router]);

  const query = useQuery({
    queryKey: ["patients", submitted],
    queryFn: () => listPatients(submitted || undefined),
    enabled: !!session,
  });

  const rows = useMemo(() => query.data ?? [], [query.data]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const next = q.trim();
    setSubmitted(next);
    skipUrlSync.current = true;
    const params = new URLSearchParams();
    if (next) params.set("q", next);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function clearSearch() {
    setQ("");
    setSubmitted("");
    skipUrlSync.current = true;
    router.replace(pathname, { scroll: false });
  }

  return (
    <div>
      <PageHeader
        title="Pacientes"
        display
        subtitle="Toque em um paciente para abrir consultas ou o perfil."
        actions={
          <Link href="/patients/new">
            <Button type="button">Novo paciente</Button>
          </Link>
        }
      />

      <form className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center" onSubmit={onSubmit}>
        <SearchField
          placeholder="Nome ou código"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Buscar pacientes"
        />
        <div className="flex gap-2">
          <Button type="submit" variant="secondary">
            Buscar
          </Button>
          {q || submitted ? (
            <Button type="button" variant="ghost" onClick={clearSearch}>
              Limpar
            </Button>
          ) : null}
        </div>
      </form>

      <ErrorText>{query.error ? authErrorMessage(query.error) : null}</ErrorText>

      {query.isLoading ? (
        <p className="text-sm text-muted">Carregando pacientes…</p>
      ) : rows.length === 0 ? (
        <EmptyState>Nenhum paciente encontrado.</EmptyState>
      ) : (
        <ul className={`space-y-3 transition ${query.isFetching ? "opacity-70" : ""}`}>
          {rows.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setSelected(p)}
                className="flex w-full items-center gap-3 rounded-2xl border border-line bg-card p-4 text-left shadow-[var(--shadow-card)] transition hover:border-primary/40"
              >
                <Avatar name={p.fullName} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-text-strong">{p.fullName}</p>
                  <p className="font-mono text-xs text-muted">
                    {p.code} · nasc. {p.birthDate}
                  </p>
                </div>
                <StatusBadge status={p.profileStatus} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <PatientEntryModal
        patient={selected}
        open={!!selected}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}

export default function PatientsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Carregando…</p>}>
      <PatientsContent />
    </Suspense>
  );
}
