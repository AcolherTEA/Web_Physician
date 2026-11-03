"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useState } from "react";

import { AttentionPanel } from "@/components/attention-panel";
import { DatePickerButton } from "@/components/date-picker";
import { QueryErrorState, Skeleton } from "@/components/skeleton";
import { ManageConsultationActions } from "@/components/manage-consultation-actions";
import { NewConsultationFlow } from "@/components/new-consultation-flow";
import { StartConsultationButton } from "@/components/start-consultation-button";
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  MetricCard,
  SearchField,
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
import { useWorkplaceStore } from "@/stores/workplace-store";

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
      return "default";
    case "IN_PROGRESS":
      return "success";
    case "COMPLETED":
      return "muted";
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
  const [newConsultOpen, setNewConsultOpen] = useState(false);
  const [allSites, setAllSites] = useState(false);
  const careSiteId = useWorkplaceStore((s) => s.careSiteId);
  const now = useMemo(() => new Date(), []);

  const from = startOfLocalDay(day);
  const to = endOfLocalDay(day);

  const query = useQuery({
    queryKey: ["my-consultations", from.toISOString(), to.toISOString()],
    queryFn: () => listMyConsultations(from.toISOString(), to.toISOString()),
    enabled: !!session,
    refetchInterval: 60_000,
  });

  const allItems = useMemo(() => {
    const list = [...(query.data ?? [])].filter((c) => c.status !== "CANCELLED");
    list.sort((a, b) => {
      const sa = a.scheduledAt ? new Date(a.scheduledAt).getTime() : 0;
      const sb = b.scheduledAt ? new Date(b.scheduledAt).getTime() : 0;
      return sa - sb;
    });
    return list;
  }, [query.data]);
  const items = useMemo(
    () =>
      allSites || !careSiteId
        ? allItems
        : allItems.filter((c) => !c.careSiteId || c.careSiteId === careSiteId),
    [allItems, allSites, careSiteId],
  );
  const hiddenOtherSites = allItems.length - items.length;

  const stats = useMemo(() => dayStats(items, now), [items, now]);

  const nextUp = useMemo(() => {
    const upcoming = items.find((c) => {
      if (c.status === "IN_PROGRESS") return true;
      if (c.status !== "SCHEDULED") return false;
      const start = plannedStart(c);
      return start && start.getTime() >= now.getTime();
    });
    return upcoming ? plannedStart(upcoming) : null;
  }, [items, now]);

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
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-text-strong md:text-4xl">
            {greet}, {name}
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {isToday ? (
              <>
                Você tem {stats.total} consulta{stats.total === 1 ? "" : "s"} hoje
                {nextUp ? `. A próxima começa às ${formatTime(nextUp)}.` : "."}
              </>
            ) : day.getTime() < startOfLocalDay(now).getTime() ? (
              "Consultas deste dia passado"
            ) : (
              "Consultas deste dia futuro"
            )}
          </p>
        </div>
        <form
          onSubmit={(e) => void onSearch(e)}
          className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
        >
          <SearchField
            placeholder="Buscar paciente"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Buscar paciente"
          />
          <Button
            type="button"
            className="w-full shrink-0 sm:w-auto"
            onClick={() => setNewConsultOpen(true)}
          >
            <Plus size={16} />
            Nova consulta
          </Button>
        </form>
      </header>

      <NewConsultationFlow open={newConsultOpen} onClose={() => setNewConsultOpen(false)} />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="rounded-full border border-line bg-card p-2.5 text-text-strong shadow-[var(--shadow-soft)] transition duration-200 hover:bg-soft"
          onClick={() => setDay((d) => addDays(d, -1))}
          aria-label="Dia anterior"
        >
          <ChevronLeft size={18} />
        </button>
        <p className="px-1 text-sm font-semibold text-text-strong first-letter:uppercase">
          {isToday ? `Hoje, ${dayLabel.replace(/^.*?,\s*/, "")}` : dayLabel}
        </p>
        <button
          type="button"
          className="rounded-full border border-line bg-card p-2.5 text-text-strong shadow-[var(--shadow-soft)] transition duration-200 hover:bg-soft"
          onClick={() => setDay((d) => addDays(d, 1))}
          aria-label="Próximo dia"
        >
          <ChevronRight size={18} />
        </button>
        <button
          type="button"
          className="rounded-full border border-line bg-card px-4 py-2.5 text-sm font-semibold text-text-strong shadow-[var(--shadow-soft)] transition duration-200 hover:bg-soft"
          onClick={() => setDay(startOfLocalDay(new Date()))}
        >
          Hoje
        </button>
        <DatePickerButton
          className="ml-auto"
          value={day}
          onChange={(d) => setDay(startOfLocalDay(d))}
        />
      </div>

      {query.error ? (
        <QueryErrorState
          message={authErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
      <div className="grid grid-cols-2 divide-y divide-line/70 rounded-[1.25rem] border border-line/70 bg-card shadow-[var(--shadow-soft)] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-4 sm:px-5">
          <MetricCard label="No dia" value={stats.total} />
        </div>
        <div className="px-4 py-4 sm:px-5">
          <MetricCard label="Feitas" value={stats.done} tone={stats.done > 0 ? "success" : "default"} />
        </div>
        <div className="px-4 py-4 sm:px-5">
          <MetricCard label="Faltam" value={stats.remaining} />
        </div>
        <div className="px-4 py-4 sm:px-5">
          <MetricCard
            label="Atrasaram"
            value={stats.late}
            tone={stats.late > 0 ? "danger" : "default"}
          />
        </div>
        <div className="col-span-2 px-4 py-4 sm:col-span-1 sm:px-5">
          <MetricCard
            label="Faltaram"
            value={stats.missed}
            tone={stats.missed > 0 ? "danger" : "default"}
          />
        </div>
      </div>

      <AttentionPanel />

      <section className="rounded-[1.25rem] border border-line/80 bg-card p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold text-text-strong">Agenda do dia</h2>
          <Link
            href="/patients"
            className="text-sm font-semibold text-primary transition hover:text-primary-dark"
          >
            Ir aos pacientes
          </Link>
        </div>
        {careSiteId && (hiddenOtherSites > 0 || allSites) ? (
          <p className="-mt-3 mb-4 text-xs text-muted">
            {allSites
              ? "Mostrando todas as unidades. "
              : hiddenOtherSites === 1
                ? "1 consulta em outra unidade não aparece aqui. "
                : `${hiddenOtherSites} consultas em outras unidades não aparecem aqui. `}
            <button
              type="button"
              className="font-semibold text-primary transition hover:text-primary-dark"
              onClick={() => setAllSites((v) => !v)}
            >
              {allSites ? "Mostrar só a unidade selecionada" : "Ver todas as unidades"}
            </button>
          </p>
        ) : null}

        {query.isLoading ? (
          <div className="space-y-4" role="status" aria-label="Carregando agenda">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-2xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState>
            Nenhuma consulta neste dia. Escolha outro dia ou agende a partir do paciente.
          </EmptyState>
        ) : (
          <ul className="relative">
            {/* vertical rail */}
            <span
              className="pointer-events-none absolute bottom-6 top-6 w-px bg-line"
              style={{ left: "calc(3.25rem + 0.625rem)" }}
              aria-hidden
            />
            <div className="space-y-4">
              {items.map((c) => (
                <AgendaRow key={c.id} consultation={c} now={now} />
              ))}
            </div>
          </ul>
        )}
      </section>
        </>
      )}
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
  const active = c.status === "IN_PROGRESS";
  const done = c.status === "COMPLETED";

  const startMut = useMutation({
    mutationFn: () => startConsultation(patientId, c.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["my-consultations"] });
      router.push(`/patients/${patientId}/consultations/${c.id}`);
    },
  });

  return (
    <li className="relative grid grid-cols-[3.25rem_1.25rem_minmax(0,1fr)] items-start gap-x-3">
      <div className="pt-4 text-right tabular-nums leading-tight">
        <p className="text-sm font-semibold text-text-strong">
          {start ? formatTime(start) : "—"}
        </p>
        <p className="mt-0.5 text-xs text-muted">{end ? formatTime(end) : ""}</p>
      </div>

      <div className="relative flex justify-center pt-[1.35rem]">
        <span
          className={`relative z-[1] h-3.5 w-3.5 rounded-full border-2 ${
            active
              ? "border-primary bg-primary shadow-[0_0_0_4px_rgba(13,85,82,0.12)]"
              : done
                ? "border-line bg-card"
                : "border-primary/40 bg-card"
          }`}
          aria-hidden
        />
      </div>

      <div
        className={`rounded-[1.25rem] border bg-card p-4 transition duration-200 sm:px-5 sm:py-4 ${
          active
            ? "border-primary shadow-[var(--shadow-card)]"
            : "border-line/80 shadow-[var(--shadow-soft)] hover:border-primary/25"
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={c.patientName || "Paciente"} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/patients/${patientId}/consultations/${c.id}`}
                  className="font-semibold text-text-strong transition hover:text-primary"
                >
                  {c.patientName || "Paciente"}
                </Link>
                <Badge variant={statusVariant(c.status)}>{statusLabel(c.status)}</Badge>
                {tone === "late" ? <Badge variant="late">Atrasada</Badge> : null}
                {tone === "missed" ? <Badge variant="crisis">Faltou</Badge> : null}
              </div>
              {(c.title?.trim() || c.careSite) && (
                <p className="mt-0.5 text-sm text-muted">
                  {[c.title?.trim(), c.careSite?.name].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
            <ManageConsultationActions consultation={c} patientId={patientId} compact iconsOnly />
            <Link href={`/patients/${patientId}/consultations/${c.id}`}>
              <Button type="button" variant="secondary">
                Abrir
              </Button>
            </Link>
            {c.status === "SCHEDULED" ? (
              <StartConsultationButton
                scheduledAt={c.scheduledAt}
                onStart={() => startMut.mutate()}
                busy={startMut.isPending}
              />
            ) : null}
            {c.status === "IN_PROGRESS" ? (
              <Link href={`/patients/${patientId}/consultations/${c.id}`}>
                <Button type="button">Continuar</Button>
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </li>
  );
}
