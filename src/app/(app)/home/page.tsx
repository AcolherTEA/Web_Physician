"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardPlus,
  Plus,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useState, type ReactNode } from "react";

import { ManageConsultationActions } from "@/components/manage-consultation-actions";
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorText,
  MetricCard,
  SearchField,
  SectionCard,
} from "@/components/ui";
import {
  addDays,
  dayStats,
  endOfLocalDay,
  formatTime,
  plannedEnd,
  plannedStart,
  startOfLocalDay,
  toDateKey,
} from "@/lib/consultation-agenda";
import { authErrorMessage } from "@/lib/api/client";
import {
  listMyConsultations,
  startConsultation,
  type Consultation,
  type ConsultationStatus,
} from "@/lib/api/consultations";
import { useAuthStore } from "@/stores/auth-store";

function greetingForHour(hour: number) {
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

function firstName(fullName: string) {
  return fullName.trim().split(/\s+/)[0] || "doutor(a)";
}

function statusLabel(status: ConsultationStatus) {
  switch (status) {
    case "SCHEDULED":
      return "Agendada";
    case "IN_PROGRESS":
      return "Em andamento";
    case "COMPLETED":
      return "Concluída";
    case "CANCELLED":
      return "Cancelada";
    default:
      return status;
  }
}

function statusVariant(
  status: ConsultationStatus,
): "pending" | "success" | "muted" | "crisis" | "default" | "late" {
  switch (status) {
    case "SCHEDULED":
      return "pending";
    case "IN_PROGRESS":
      return "default";
    case "COMPLETED":
      return "success";
    case "CANCELLED":
      return "muted";
    default:
      return "muted";
  }
}

function rowTone(c: Consultation, now: Date): "late" | "missed" | null {
  if (c.status !== "SCHEDULED") return null;
  const end = plannedEnd(c);
  const start = plannedStart(c);
  if (!end || !start) return null;
  if (end.getTime() < now.getTime()) return "missed";
  if (start.getTime() < now.getTime()) return "late";
  return null;
}

export default function AgendaHomePage() {
  const router = useRouter();
  const session = useAuthStore((s) => s.session);
  const [search, setSearch] = useState("");
  const [day, setDay] = useState(() => startOfLocalDay(new Date()));
  const now = useMemo(() => new Date(), []);

  const from = startOfLocalDay(day);
  const to = endOfLocalDay(day);

  const query = useQuery({
    queryKey: ["my-consultations", from.toISOString(), to.toISOString()],
    queryFn: () => listMyConsultations(from.toISOString(), to.toISOString()),
    enabled: !!session,
    refetchInterval: 60_000,
  });

  const items = useMemo(() => {
    const list = [...(query.data ?? [])];
    list.sort((a, b) => {
      const sa = a.scheduledAt ? new Date(a.scheduledAt).getTime() : 0;
      const sb = b.scheduledAt ? new Date(b.scheduledAt).getTime() : 0;
      return sa - sb;
    });
    return list;
  }, [query.data]);

  const stats = useMemo(() => dayStats(items, now), [items, now]);

  const isToday = toDateKey(day) === toDateKey(now);
  const dayLabel = day.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const q = search.trim();
    router.push(q ? `/patients?q=${encodeURIComponent(q)}` : "/patients");
  }

  const greet = greetingForHour(now.getHours());
  const name = session ? firstName(session.user.fullName) : "";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm capitalize text-muted">{dayLabel}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-text-strong md:text-4xl">
            {greet}, {name}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {isToday
              ? "Suas consultas de hoje"
              : day.getTime() < startOfLocalDay(now).getTime()
                ? "Consultas deste dia passado"
                : "Consultas deste dia futuro"}
          </p>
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

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-xl border border-line p-2 text-text-strong hover:bg-soft"
            onClick={() => setDay((d) => addDays(d, -1))}
            aria-label="Dia anterior"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            className="rounded-xl border border-line px-3 py-2 text-sm font-semibold text-text-strong hover:bg-soft"
            onClick={() => setDay(startOfLocalDay(new Date()))}
          >
            Hoje
          </button>
          <button
            type="button"
            className="rounded-xl border border-line p-2 text-text-strong hover:bg-soft"
            onClick={() => setDay((d) => addDays(d, 1))}
            aria-label="Próximo dia"
          >
            <ChevronRight size={18} />
          </button>
          <span className="ml-1 inline-flex items-center gap-1.5 text-sm font-semibold capitalize text-text-strong">
            <CalendarDays size={16} className="text-primary" />
            {dayLabel}
          </span>
        </div>
        <input
          type="date"
          className="rounded-2xl border border-input-border bg-input-bg px-3 py-2 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          value={toDateKey(day)}
          onChange={(e) => {
            if (e.target.value) {
              const [y, m, d] = e.target.value.split("-").map(Number);
              setDay(new Date(y, m - 1, d));
            }
          }}
          aria-label="Escolher data"
        />
      </div>

      <ErrorText>{query.error ? authErrorMessage(query.error) : null}</ErrorText>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <MetricCard label="No dia" value={stats.total} hint="consultas listadas" />
        <MetricCard
          label="Feitas"
          value={stats.done}
          hint="concluídas"
          tone={stats.done > 0 ? "success" : "default"}
        />
        <MetricCard label="Faltam" value={stats.remaining} hint="ainda na agenda" />
        <MetricCard
          label="Atrasaram"
          value={stats.late}
          hint="já passaram do início"
          tone={stats.late > 0 ? "danger" : "default"}
        />
        <MetricCard
          label="Faltaram"
          value={stats.missed}
          hint="passaram do horário sem concluir"
          tone={stats.missed > 0 ? "danger" : "default"}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <SectionCard
          title="Agenda do dia"
          description="Abra a consulta, inicie o atendimento ou ajuste o horário."
        >
          {query.isLoading ? (
            <p className="text-sm text-muted">Carregando agenda…</p>
          ) : items.length === 0 ? (
            <EmptyState>
              Nenhuma consulta neste dia. Escolha outro dia ou agende a partir do paciente.
            </EmptyState>
          ) : (
            <ul className="space-y-3">
              {items.map((c) => (
                <AgendaRow key={c.id} consultation={c} now={now} />
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Ações rápidas">
          <div className="space-y-2">
            <QuickAction
              href="/patients"
              icon={<ClipboardPlus size={18} />}
              label="Ir aos pacientes"
            />
            <QuickAction
              href="/patients/new"
              icon={<UserPlus size={18} />}
              label="Cadastrar paciente"
            />
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            Para agendar, abra o paciente e use o calendário de densidade na tela de consultas.
          </p>
        </SectionCard>
      </div>
    </div>
  );
}

function AgendaRow({ consultation: c, now }: { consultation: Consultation; now: Date }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const start = plannedStart(c);
  const end = plannedEnd(c);
  const tone = rowTone(c, now);
  const patientId = c.patientId;

  const startMut = useMutation({
    mutationFn: () => startConsultation(patientId, c.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["my-consultations"] });
      router.push(`/patients/${patientId}/consultations/${c.id}`);
    },
  });

  return (
    <li className="rounded-2xl border border-line bg-soft/40 p-4 transition hover:border-primary/40">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Avatar name={c.patientName || "Paciente"} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/patients/${patientId}/consultations/${c.id}`}
                className="font-semibold text-text-strong hover:text-primary"
              >
                {c.patientName || "Paciente"}
              </Link>
              <Badge variant={statusVariant(c.status)}>{statusLabel(c.status)}</Badge>
              {tone === "late" ? <Badge variant="late">Atrasada</Badge> : null}
              {tone === "missed" ? <Badge variant="crisis">Faltou</Badge> : null}
            </div>
            {c.patientCode ? (
              <p className="font-mono text-xs text-muted">{c.patientCode}</p>
            ) : null}
            <p className="mt-1 text-sm text-muted">
              {start && end
                ? `${formatTime(start)} – ${formatTime(end)}`
                : "Sem horário"}
              {c.title?.trim() ? ` · ${c.title.trim()}` : ""}
            </p>
            {c.careSite ? (
              <p className="mt-0.5 text-xs text-muted">
                {[c.careSite.organizationName, c.careSite.name].filter(Boolean).join(" · ")}
              </p>
            ) : null}
            <div className="mt-3">
              <ManageConsultationActions
                consultation={c}
                patientId={patientId}
                compact
              />
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
          <Link href={`/patients/${patientId}/consultations/${c.id}`}>
            <Button type="button" variant="secondary">
              Abrir
            </Button>
          </Link>
          {c.status === "SCHEDULED" ? (
            <Button
              type="button"
              onClick={() => startMut.mutate()}
              disabled={startMut.isPending}
            >
              Iniciar
            </Button>
          ) : null}
          {c.status === "IN_PROGRESS" ? (
            <Link href={`/patients/${patientId}/consultations/${c.id}`}>
              <Button type="button">Continuar</Button>
            </Link>
          ) : null}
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
