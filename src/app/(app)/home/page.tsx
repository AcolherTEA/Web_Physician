"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ClipboardPlus,
  MailPlus,
  Plus,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useState, type ReactNode } from "react";

import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorText,
  MetricCard,
  SearchField,
  SectionCard,
  reasonBadgeVariant,
} from "@/components/ui";
import { getAttentionInbox, type AttentionItem } from "@/lib/api/clinical";
import { authErrorMessage } from "@/lib/api/client";
import { useAuthStore } from "@/stores/auth-store";

const REASON_LABEL: Record<string, string> = {
  LATE_DIARY: "Diário atrasado",
  CRISIS: "Crise recente",
  PENDING_CAREGIVER: "Cuidador pendente",
  LOW_ADHERENCE: "Adesão baixa",
};

function greetingForHour(hour: number) {
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

function formatLongDate(d = new Date()) {
  return d.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

function firstName(fullName: string) {
  return fullName.trim().split(/\s+/)[0] || "doutor(a)";
}

export default function AttentionHomePage() {
  const router = useRouter();
  const session = useAuthStore((s) => s.session);
  const [search, setSearch] = useState("");

  const query = useQuery({
    queryKey: ["attention"],
    queryFn: getAttentionInbox,
    enabled: !!session,
  });

  const items = useMemo(() => query.data ?? [], [query.data]);

  const metrics = useMemo(() => {
    const crises = items.filter(
      (i) => i.reasons.includes("CRISIS") || i.crisisCount7d > 0,
    ).length;
    const meds = items.reduce((acc, i) => acc + (i.skippedMeds7d || 0), 0);
    const pending = items.filter(
      (i) =>
        i.reasons.includes("PENDING_CAREGIVER") || i.profileStatus === "PENDING_CAREGIVER",
    ).length;
    return {
      attention: items.length,
      crises,
      meds,
      pending,
    };
  }, [items]);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const q = search.trim();
    router.push(q ? `/patients?q=${encodeURIComponent(q)}` : "/patients");
  }

  const now = new Date();
  const greet = greetingForHour(now.getHours());
  const name = session ? firstName(session.user.fullName) : "";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm capitalize text-muted">{formatLongDate(now)}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-text-strong md:text-4xl">
            {greet}, {name}
          </h1>
        </div>
        <form
          onSubmit={(e) => void onSearch(e)}
          className="flex w-full flex-col gap-2 sm:flex-row sm:items-center lg:w-auto lg:max-w-xl"
        >
          <SearchField
            placeholder="Buscar paciente ou código"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Buscar paciente ou código"
          />
          <Link href="/patients/new" className="shrink-0">
            <Button type="button" className="w-full sm:w-auto">
              <Plus size={16} />
              Novo paciente
            </Button>
          </Link>
        </form>
      </div>

      <ErrorText>{query.error ? authErrorMessage(query.error) : null}</ErrorText>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Em atenção"
          value={metrics.attention}
          hint="pacientes nos últimos 7 dias"
        />
        <MetricCard
          label="Crises registradas"
          value={metrics.crises}
          hint={metrics.crises === 1 ? "1 paciente afetado" : `${metrics.crises} pacientes afetados`}
          tone={metrics.crises > 0 ? "danger" : "default"}
        />
        <MetricCard
          label="Medicações atrasadas ou puladas"
          value={metrics.meds}
          hint={metrics.meds === 0 ? "adesão sem alertas" : "registros nos últimos 7 dias"}
        />
        <MetricCard
          label="Convites pendentes"
          value={metrics.pending}
          hint="aguardando cuidador"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <SectionCard
          title="Requer sua atenção"
          description="Priorize atrasos, crises e vínculos pendentes."
        >
          {query.isLoading ? (
            <p className="text-sm text-muted">Carregando inbox…</p>
          ) : items.length === 0 ? (
            <EmptyState>Nenhum alerta no momento. O caselo está em dia.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {items.map((item) => (
                <AttentionRow key={item.patientId} item={item} />
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Ações rápidas">
          <div className="space-y-2">
            <QuickAction
              href="/patients"
              icon={<ClipboardPlus size={18} />}
              label="Prescrever medicamento"
            />
            <QuickAction
              href="/patients/new"
              icon={<UserPlus size={18} />}
              label="Cadastrar paciente"
            />
            <QuickAction
              href="/patients"
              icon={<MailPlus size={18} />}
              label="Convidar cuidador por e-mail"
            />
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            Convites usam o e-mail do cuidador. Se já existir conta, o vínculo é imediato.
          </p>
        </SectionCard>
      </div>
    </div>
  );
}

function AttentionRow({ item }: { item: AttentionItem }) {
  const pending =
    item.reasons.includes("PENDING_CAREGIVER") || item.profileStatus === "PENDING_CAREGIVER";

  return (
    <li className="rounded-2xl border border-line bg-soft/40 p-4 transition hover:border-primary/40">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Avatar name={item.fullName} />
          <div className="min-w-0">
            <Link
              href={`/patients/${item.patientId}`}
              className="font-semibold text-text-strong hover:text-primary"
            >
              {item.fullName}
            </Link>
            <p className="font-mono text-xs text-muted">{item.code}</p>
            <p className="mt-1 text-xs text-muted">
              Atrasos {item.lateDiaryCount} · Crises {item.crisisCount7d} · Meds puladas{" "}
              {item.skippedMeds7d}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {item.reasons.map((reason) => (
                <Badge key={reason} variant={reasonBadgeVariant(reason)}>
                  {REASON_LABEL[reason] ?? reason}
                </Badge>
              ))}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
          {pending ? (
            <Link href={`/patients/${item.patientId}#convite`}>
              <Button type="button" variant="secondary">
                Reenviar convite
              </Button>
            </Link>
          ) : (
            <Link href={`/patients/${item.patientId}/history`}>
              <Button type="button">Ver histórico</Button>
            </Link>
          )}
        </div>
      </div>
    </li>
  );
}

function QuickAction({
  href,
  icon,
  label,
}: {
  href: string;
  icon: ReactNode;
  label: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-2xl border border-line bg-soft/50 px-3 py-3 text-sm font-semibold text-text-strong transition hover:border-primary hover:bg-primary-soft/40"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
        {icon}
      </span>
      {label}
    </Link>
  );
}
