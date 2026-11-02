"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpDown,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Plus,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from "react";

import { PatientEntryModal } from "@/components/patient-entry-modal";
import { PageSkeleton, QueryErrorState, Skeleton } from "@/components/skeleton";
import type { PatientEntryTarget } from "@/components/patient-entry-modal";
import {
  Avatar,
  Button,
  EmptyState,
  PageHeader,
  SearchField,
} from "@/components/ui";
import { authErrorMessage } from "@/lib/api/client";
import { MAX_PAGE_SIZE, pageContent } from "@/lib/api/pagination";
import { listPatients } from "@/lib/api/patients";
import type { PatientSummary } from "@/lib/api/types";
import { useAuthStore } from "@/stores/auth-store";

type StatusFilter = "all" | "pending" | "complete";
type SortKey = "name-asc" | "name-desc";

function formatBirthDate(value: string) {
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  return value;
}

function isPending(p: PatientSummary) {
  return p.profileStatus === "PENDING_CAREGIVER";
}

function PatientsContent() {
  const session = useAuthStore((s) => s.session);
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const urlQ = searchParams.get("q") ?? "";
  const urlStatus = (searchParams.get("status") as StatusFilter | null) ?? "all";
  const [q, setQ] = useState(urlQ);
  const [submitted, setSubmitted] = useState(urlQ);
  const [status, setStatus] = useState<StatusFilter>(
    urlStatus === "pending" || urlStatus === "complete" ? urlStatus : "all",
  );
  const [sort, setSort] = useState<SortKey>("name-asc");
  const skipUrlSync = useRef(false);
  const [selected, setSelected] = useState<PatientEntryTarget | null>(null);

  useEffect(() => {
    if (skipUrlSync.current) {
      skipUrlSync.current = false;
      return;
    }
    setQ(urlQ);
    setSubmitted(urlQ);
    setStatus(urlStatus === "pending" || urlStatus === "complete" ? urlStatus : "all");
  }, [urlQ, urlStatus]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const next = q.trim();
      if (next === submitted) return;
      setSubmitted(next);
      skipUrlSync.current = true;
      const params = new URLSearchParams();
      if (next) params.set("q", next);
      if (status !== "all") params.set("status", status);
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, 300);
    return () => window.clearTimeout(handle);
  }, [q, submitted, status, pathname, router]);

  const catalogQuery = useQuery({
    queryKey: ["patients", ""],
    queryFn: () => listPatients({ size: MAX_PAGE_SIZE }),
    enabled: !!session,
    staleTime: 60_000,
  });

  const listQuery = useQuery({
    queryKey: ["patients", submitted],
    queryFn: () =>
      listPatients(
        submitted ? { q: submitted, size: MAX_PAGE_SIZE } : { size: MAX_PAGE_SIZE },
      ),
    enabled: !!session,
  });

  const catalog = pageContent(catalogQuery.data);
  const searched = pageContent(listQuery.data);

  const totalCount = catalog.length;
  const pendingCount = useMemo(() => catalog.filter(isPending).length, [catalog]);

  const statusCounts = useMemo(() => {
    const pending = searched.filter(isPending).length;
    return {
      all: searched.length,
      pending,
      complete: searched.length - pending,
    };
  }, [searched]);

  const rows = useMemo(() => {
    const list =
      status === "pending"
        ? searched.filter(isPending)
        : status === "complete"
          ? searched.filter((p) => !isPending(p))
          : searched.slice();
    list.sort((a, b) => {
      const cmp = a.fullName.localeCompare(b.fullName, "pt-BR", { sensitivity: "base" });
      return sort === "name-asc" ? cmp : -cmp;
    });
    return list;
  }, [searched, status, sort]);

  function syncUrl(nextQ: string, nextStatus: StatusFilter) {
    skipUrlSync.current = true;
    const params = new URLSearchParams();
    if (nextQ) params.set("q", nextQ);
    if (nextStatus !== "all") params.set("status", nextStatus);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const next = q.trim();
    setSubmitted(next);
    syncUrl(next, status);
  }

  function clearSearch() {
    setQ("");
    setSubmitted("");
    syncUrl("", status);
  }

  function changeStatus(next: StatusFilter) {
    setStatus(next);
    syncUrl(submitted, next);
  }

  const pills: Array<{ value: StatusFilter; label: string; count: number }> = [
    { value: "all", label: "Todos", count: statusCounts.all },
    { value: "pending", label: "Pendentes", count: statusCounts.pending },
    { value: "complete", label: "Completos", count: statusCounts.complete },
  ];

  return (
    <div>
      <PageHeader
        title="Pacientes"
        display
        subtitle="Visão global: qualquer médico da plataforma vê todos os pacientes — não há vínculo por organização ou unidade"
        actions={
          <Link href="/patients/new">
            <Button type="button">
              <Plus size={16} strokeWidth={2.25} aria-hidden />
              Novo paciente
            </Button>
          </Link>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-4 rounded-[1.25rem] border border-line/80 bg-card px-5 py-4 shadow-[var(--shadow-soft)]">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <Users size={22} strokeWidth={1.75} aria-hidden />
          </span>
          <div>
            <p className="font-display text-3xl font-semibold tabular-nums tracking-tight text-text-strong">
              {catalogQuery.isLoading ? "—" : totalCount}
            </p>
            <p className="text-sm text-muted">Pacientes cadastrados</p>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-[1.25rem] border border-line/80 bg-card px-5 py-4 shadow-[var(--shadow-soft)]">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-soft text-amber">
            <Clock3 size={22} strokeWidth={1.75} aria-hidden />
          </span>
          <div>
            <p className="font-display text-3xl font-semibold tabular-nums tracking-tight text-text-strong">
              {catalogQuery.isLoading ? "—" : pendingCount}
            </p>
            <p className="text-sm text-muted">Cadastros pendentes</p>
          </div>
        </div>
      </div>

      <section className="mb-5 rounded-[1.25rem] border border-line/80 bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5">
        <form className="flex items-center gap-2" onSubmit={onSubmit}>
          <SearchField
            placeholder="Buscar por nome ou código"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Buscar pacientes"
            className="flex-1"
          />
          <button
            type="button"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-card text-muted transition hover:bg-soft hover:text-text-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            aria-label="Filtros avançados"
            title="Use as abas abaixo para filtrar por status"
          >
            <SlidersHorizontal size={18} aria-hidden />
          </button>
          {q || submitted ? (
            <Button type="button" variant="ghost" onClick={clearSearch} className="hidden sm:inline-flex">
              Limpar
            </Button>
          ) : null}
        </form>

        <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Filtrar por status">
          {pills.map((pill) => {
            const active = status === pill.value;
            return (
              <button
                key={pill.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => changeStatus(pill.value)}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
                  active
                    ? "bg-primary text-on-primary shadow-[var(--shadow-soft)]"
                    : "bg-soft text-muted hover:text-text-strong"
                }`}
              >
                {pill.label} ({pill.count})
              </button>
            );
          })}
        </div>
      </section>

      {listQuery.error ? (
        <QueryErrorState
          message={authErrorMessage(listQuery.error)}
          onRetry={() => void listQuery.refetch()}
        />
      ) : (
        <>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2 px-1">
        <div>
          <h2 className="text-lg font-semibold text-text-strong">Lista de pacientes</h2>
          <div className="text-sm text-muted">
            {listQuery.isLoading ? (
              <Skeleton className="inline-block h-4 w-52 max-w-full rounded-full" />
            ) : (
              <>
                {`Exibindo ${rows.length} de ${statusCounts.all} paciente${statusCounts.all === 1 ? "" : "s"}`}
                {submitted ? ` · busca “${submitted}”` : ""}
              </>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSort((s) => (s === "name-asc" ? "name-desc" : "name-asc"))}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-muted transition hover:bg-soft hover:text-text-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          aria-label={sort === "name-asc" ? "Ordenar Z–A" : "Ordenar A–Z"}
          title={sort === "name-asc" ? "Ordenar Z–A" : "Ordenar A–Z"}
        >
          <ArrowUpDown size={16} aria-hidden />
          Nome
        </button>
      </div>

      {listQuery.isLoading ? (
        <div className="space-y-3" role="status" aria-label="Carregando pacientes">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-[4.25rem] w-full rounded-[1.25rem]" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState>
          {submitted || status !== "all"
            ? "Nenhum paciente encontrado com esses filtros."
            : "Nenhum paciente cadastrado ainda."}
        </EmptyState>
      ) : (
        <ul className={`space-y-3 transition ${listQuery.isFetching ? "opacity-70" : ""}`}>
          {rows.map((p) => {
            const pending = isPending(p);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setSelected(p)}
                  className="flex w-full items-center gap-3 rounded-[1.25rem] border border-line/80 bg-card p-4 text-left shadow-[var(--shadow-soft)] transition duration-200 hover:border-primary/30 hover:shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                >
                  <Avatar name={p.fullName} tone="soft" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-text-strong">{p.fullName}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      <span className="font-mono">{p.code}</span>
                      {" · "}
                      Nasc. {formatBirthDate(p.birthDate)}
                    </p>
                  </div>
                  <span
                    className={`hidden items-center gap-1.5 text-sm font-medium sm:inline-flex ${
                      pending ? "text-amber" : "text-success"
                    }`}
                  >
                    {pending ? (
                      <Clock3 size={16} strokeWidth={2} aria-hidden />
                    ) : (
                      <CheckCircle2 size={16} strokeWidth={2} aria-hidden />
                    )}
                    {pending ? "Vínculo com cuidador pendente" : "Cadastro completo"}
                  </span>
                  <span className="sm:hidden">
                    {pending ? (
                      <Clock3 size={18} className="text-amber" aria-label="Pendente" />
                    ) : (
                      <CheckCircle2 size={18} className="text-success" aria-label="Completo" />
                    )}
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
        </>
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
    <Suspense fallback={<PageSkeleton variant="list" />}>
      <PatientsContent />
    </Suspense>
  );
}
