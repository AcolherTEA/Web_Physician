"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Clock3, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

import { QueryErrorState } from "@/components/skeleton";
import { Button, ErrorText, Field, SoftSelect } from "@/components/ui";
import { getPatient } from "@/lib/api/patients";
import {
  SUGGESTED_DURATION_MINUTES,
  WORKDAY_MINUTES,
  WORK_END_HOUR,
  WORK_START_HOUR,
  addDays,
  bookedMinutesByDay,
  atMinutesOnDay,
  busyBlocksForDay,
  combineDayAndTime,
  conflictsWithBusy,
  countByDay,
  densityColor,
  durationMinutes,
  earliestPlacement,
  fitStatus,
  formatDuration,
  formatTime,
  freeIntervalsForDay,
  futureFreeIntervals,
  minutesFromMidnight,
  monthGrid,
  parseDateKey,
  parseLocalInputValue,
  placeDurationAt,
  roundToMinutes,
  startOfLocalDay,
  toDateKey,
  toLocalInputValue,
  toTimeInputValue,
  workWindow,
  type BusyBlock,
  type FreeInterval,
} from "@/lib/consultation-agenda";
import { authErrorMessage } from "@/lib/api/client";
import {
  createConsultation,
  listMyConsultations,
  updateConsultation,
  type Consultation,
} from "@/lib/api/consultations";
import { getMyWorkplace } from "@/lib/api/workplace";
import { useAuthStore } from "@/stores/auth-store";
import { useWorkplaceStore } from "@/stores/workplace-store";

type Mode =
  | { kind: "create"; patientId: string; title?: string }
  | { kind: "reschedule"; patientId: string; consultation: Consultation };

type Props = {
  open: boolean;
  mode: Mode | null;
  onClose: () => void;
  onDone?: (consultation: Consultation) => void;
};

const WEEKDAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const PX_PER_HOUR = 56;
const SNAP_MINUTES = 5;
const DURATION_PRESETS = [30, 45, 60, 90] as const;

const BUSY_PALETTE = [
  { bg: "rgba(186, 214, 240, 0.85)", text: "#2a4f6e", border: "rgba(120, 160, 200, 0.45)" },
  { bg: "rgba(186, 228, 210, 0.85)", text: "#2a5c4a", border: "rgba(110, 180, 150, 0.45)" },
  { bg: "rgba(232, 212, 186, 0.9)", text: "#6b4e2e", border: "rgba(200, 160, 110, 0.4)" },
  { bg: "rgba(214, 200, 232, 0.85)", text: "#4a3a6b", border: "rgba(160, 140, 190, 0.4)" },
] as const;

function busyTone(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h + seed.charCodeAt(i) * (i + 1)) % 997;
  return BUSY_PALETTE[h % BUSY_PALETTE.length];
}

function initialScheduleForm(mode: Mode) {
  const workplaceDefault = useWorkplaceStore.getState().careSiteId ?? "";
  if (mode.kind === "reschedule" && mode.consultation.scheduledAt) {
    const base = new Date(mode.consultation.scheduledAt);
    const end = mode.consultation.scheduledEndAt
      ? new Date(mode.consultation.scheduledEndAt)
      : new Date(base.getTime() + SUGGESTED_DURATION_MINUTES * 60_000);
    return {
      viewMonth: startOfLocalDay(new Date(base.getFullYear(), base.getMonth(), 1)),
      selectedKey: toDateKey(base),
      startLocal: toLocalInputValue(base),
      endLocal: toLocalInputValue(end),
      durationMin: Math.max(5, durationMinutes(base, end)),
      title: (mode.consultation.title ?? "").trim(),
      selectedCareSiteId: mode.consultation.careSiteId || workplaceDefault || "",
    };
  }
  const today = startOfLocalDay(new Date());
  return {
    viewMonth: startOfLocalDay(new Date(today.getFullYear(), today.getMonth(), 1)),
    selectedKey: toDateKey(today),
    startLocal: "",
    endLocal: "",
    durationMin: SUGGESTED_DURATION_MINUTES,
    title: mode.kind === "create" ? (mode.title ?? "") : "",
    selectedCareSiteId: workplaceDefault || "",
  };
}

export function ScheduleConsultationModal({ open, mode, onClose, onDone }: Props) {
  if (!open || !mode) return null;
  const sessionKey =
    mode.kind === "create"
      ? `create-${mode.patientId}`
      : `reschedule-${mode.consultation.id}`;
  return (
    <ScheduleConsultationModalSession
      key={sessionKey}
      mode={mode}
      onClose={onClose}
      onDone={onDone}
    />
  );
}

function ScheduleConsultationModalSession({ mode, onClose, onDone }: Omit<Props, "open"> & { mode: Mode }) {
  const queryClient = useQueryClient();
  const session = useAuthStore((s) => s.session);
  const organizationId = useWorkplaceStore((s) => s.organizationId);
  const defaultCareSiteId = useWorkplaceStore((s) => s.careSiteId);
  const initial = initialScheduleForm(mode);
  const [viewMonth, setViewMonth] = useState(initial.viewMonth);
  const [selectedKey, setSelectedKey] = useState(initial.selectedKey);
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const [startLocal, setStartLocal] = useState(initial.startLocal);
  const [endLocal, setEndLocal] = useState(initial.endLocal);
  const [durationMin, setDurationMin] = useState(initial.durationMin);
  const [title, setTitle] = useState(initial.title);
  const [selectedCareSiteId, setSelectedCareSiteId] = useState(initial.selectedCareSiteId);
  const [unitTouched, setUnitTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placeHint, setPlaceHint] = useState<string | null>(null);

  const range = useMemo(() => {
    const first = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1);
    const last = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0);
    const from = addDays(first, -7);
    const to = addDays(last, 8);
    return { from: from.toISOString(), to: to.toISOString() };
  }, [viewMonth]);

  const workplace = useQuery({
    queryKey: ["my-workplace"],
    queryFn: getMyWorkplace,
    enabled: !!session,
    staleTime: 60_000,
  });

  const patientIdForLabel =
    mode.kind === "create" || mode.kind === "reschedule" ? mode.patientId : null;

  const patientQuery = useQuery({
    queryKey: ["patient", patientIdForLabel],
    queryFn: () => getPatient(patientIdForLabel!),
    enabled: !!session && !!patientIdForLabel,
    staleTime: 60_000,
  });

  const patientLabel =
    patientQuery.data?.fullName ||
    (mode?.kind === "reschedule" ? mode.consultation.patientName : null) ||
    null;

  const sitesForOrg = useMemo(() => {
    const orgs = workplace.data?.organizations ?? [];
    const org = orgs.find((o) => o.id === organizationId) ?? orgs[0];
    const sites = (org?.sites ?? []).filter((s) => s.active);
    if (!defaultCareSiteId) return sites;
    return [...sites].sort((a, b) => {
      if (a.id === defaultCareSiteId) return -1;
      if (b.id === defaultCareSiteId) return 1;
      return a.name.localeCompare(b.name, "pt-BR");
    });
  }, [workplace.data, organizationId, defaultCareSiteId]);

  const resolvedCareSiteId = useMemo(() => {
    if (!sitesForOrg.length) return selectedCareSiteId;
    if (
      !unitTouched &&
      defaultCareSiteId &&
      sitesForOrg.some((s) => s.id === defaultCareSiteId)
    ) {
      return defaultCareSiteId;
    }
    if (sitesForOrg.some((s) => s.id === selectedCareSiteId)) return selectedCareSiteId;
    if (defaultCareSiteId && sitesForOrg.some((s) => s.id === defaultCareSiteId)) {
      return defaultCareSiteId;
    }
    return sitesForOrg[0]?.id ?? "";
  }, [sitesForOrg, selectedCareSiteId, defaultCareSiteId, unitTouched]);

  const orgName = useMemo(() => {
    const orgs = workplace.data?.organizations ?? [];
    return (
      orgs.find((o) => o.id === organizationId)?.name ??
      orgs[0]?.name ??
      "Organização"
    );
  }, [workplace.data, organizationId]);

  const agenda = useQuery({
    queryKey: ["my-consultations", range.from, range.to],
    queryFn: () => listMyConsultations(range.from, range.to),
    enabled: true,
  });

  const items = useMemo(() => agenda.data ?? [], [agenda.data]);
  const byDay = useMemo(() => countByDay(items), [items]);
  const minutesByDay = useMemo(() => bookedMinutesByDay(items), [items]);
  const [openedAt] = useState(() => Date.now());
  const todayStart = startOfLocalDay(new Date(openedAt)).getTime();

  const selectedDay = useMemo(() => parseDateKey(selectedKey), [selectedKey]);
  const busy = useMemo(
    () => busyBlocksForDay(items, selectedDay),
    [items, selectedDay],
  );
  const excludeId = mode.kind === "reschedule" ? mode.consultation.id : undefined;
  const freeAll = useMemo(
    () => freeIntervalsForDay(selectedDay, busy, excludeId),
    [selectedDay, busy, excludeId],
  );
  /** Intervalos ainda agendáveis (sem horário já passado). */
  const free = useMemo(() => futureFreeIntervals(freeAll), [freeAll]);

  const autoPlacement = useMemo(() => {
    if (mode.kind !== "create" || startLocal || endLocal || agenda.isLoading || !agenda.data) {
      return null;
    }
    const day = parseDateKey(selectedKey);
    const gaps = futureFreeIntervals(
      freeIntervalsForDay(day, busyBlocksForDay(items, day), excludeId),
    );
    return earliestPlacement(gaps, durationMin);
  }, [mode.kind, startLocal, endLocal, agenda.isLoading, agenda.data, selectedKey, items, durationMin, excludeId]);

  const effectiveStartLocal =
    startLocal || (autoPlacement ? toLocalInputValue(autoPlacement.start) : "");
  const effectiveEndLocal = endLocal || (autoPlacement ? toLocalInputValue(autoPlacement.end) : "");

  const draftStart = effectiveStartLocal ? parseLocalInputValue(effectiveStartLocal) : null;
  const draftEnd = effectiveEndLocal ? parseLocalInputValue(effectiveEndLocal) : null;
  const draftValid =
    !!draftStart &&
    !!draftEnd &&
    !Number.isNaN(draftStart.getTime()) &&
    !Number.isNaN(draftEnd.getTime()) &&
    draftEnd.getTime() > draftStart.getTime();

  const fit = useMemo(() => {
    if (!draftValid || !draftStart || !draftEnd) {
      return null;
    }
    return fitStatus(free, draftStart, draftEnd);
  }, [draftValid, draftStart, draftEnd, free]);

  const overlapsBusy = useMemo(() => {
    if (!draftValid || !draftStart || !draftEnd) return false;
    return conflictsWithBusy(busy, draftStart, draftEnd, excludeId);
  }, [draftValid, draftStart, draftEnd, busy, excludeId]);

  const PAST_TOLERANCE_MS = 60_000;
  const startsInPast =
    !!draftStart && draftStart.getTime() < openedAt - PAST_TOLERANCE_MS;

  /** Free of physician conflicts and fully inside a workday free gap; not in the past. */
  const scheduleOk = draftValid && !!fit?.fits && !overlapsBusy && !startsInPast;

  const applyTimes = useCallback((start: Date, end: Date) => {
    setStartLocal(toLocalInputValue(start));
    setEndLocal(toLocalInputValue(end));
    setDurationMin(Math.max(5, durationMinutes(start, end)));
    setSelectedKey(toDateKey(start));
  }, []);

  const placeEarliest = useCallback(
    (day: Date, duration: number, dayFree?: FreeInterval[]) => {
      const gaps = futureFreeIntervals(
        dayFree ??
          freeIntervalsForDay(day, busyBlocksForDay(items, day), excludeId),
      );
      const placement = earliestPlacement(gaps, duration);
      if (!placement) {
        setSelectedKey(toDateKey(day));
        setStartLocal("");
        setEndLocal("");
        setPlaceHint(
          `Nenhum intervalo livre de pelo menos ${formatDuration(duration)} neste dia.`,
        );
        return false;
      }
      applyTimes(placement.start, placement.end);
      setPlaceHint(
        `Encaixado no primeiro horário livre: ${formatTime(placement.start)} – ${formatTime(placement.end)}.`,
      );
      return true;
    },
    [items, excludeId, applyTimes],
  );

  const save = useMutation({
    mutationFn: async () => {
      if (!effectiveStartLocal || !effectiveEndLocal) throw new Error("Informe início e fim.");
      const start = parseLocalInputValue(effectiveStartLocal);
      const end = parseLocalInputValue(effectiveEndLocal);
      if (!start || !end) {
        throw new Error("Horários inválidos.");
      }
      if (end.getTime() <= start.getTime()) {
        throw new Error("O término deve ser depois do início.");
      }
      if (start.getTime() < Date.now() - 60_000) {
        throw new Error("Não é possível agendar em um horário que já passou.");
      }
      if (conflictsWithBusy(busy, start, end, excludeId) || !fitStatus(free, start, end).fits) {
        throw new Error("Horário sobrepõe outra consulta. Escolha um intervalo livre.");
      }
      const siteId = resolvedCareSiteId || defaultCareSiteId;
      if (!siteId) {
        throw new Error("Selecione a unidade de atendimento desta consulta.");
      }
      const body = {
        scheduledAt: start.toISOString(),
        scheduledEndAt: end.toISOString(),
        careSiteId: siteId,
        title: title.trim() || undefined,
      };
      if (mode.kind === "create") {
        return createConsultation(mode.patientId, { startNow: false, ...body });
      }
      return updateConsultation(mode.patientId, mode.consultation.id, body);
    },
    onSuccess: async (c) => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["my-consultations"] });
      if (mode) {
        await queryClient.invalidateQueries({
          queryKey: ["consultations", mode.patientId],
        });
        if (mode.kind === "reschedule") {
          await queryClient.invalidateQueries({
            queryKey: ["consultation", mode.patientId, mode.consultation.id],
          });
        }
      }
      onDone?.(c);
      onClose();
    },
    onError: (err) => setError(authErrorMessage(err)),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !save.isPending) onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [save.isPending, onClose]);

  function onDurationChange(raw: string) {
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 5) {
      setDurationMin(n || 0);
      return;
    }
    const duration = Math.min(Math.round(n), 12 * 60);
    setDurationMin(duration);
    const ok = placeEarliest(selectedDay, duration, free);
    if (!ok) setPlaceHint(
      `Nenhum intervalo livre comporta ${formatDuration(duration)} neste dia.`,
    );
  }

  function pickDay(d: Date) {
    setSelectedKey(toDateKey(d));
    const dayBusy = busyBlocksForDay(items, d);
    const dayFree = freeIntervalsForDay(d, dayBusy, excludeId);
    placeEarliest(d, Math.max(5, durationMin), dayFree);
  }

  function onStartTimeChange(time: string) {
    if (!time) return;
    const start = combineDayAndTime(selectedDay, time);
    if (start.getTime() < Date.now() - 60_000) {
      setStartLocal(toLocalInputValue(start));
      setPlaceHint("Horário passado inválido — escolha um horário a partir de agora.");
      const end = new Date(start.getTime() + Math.max(5, durationMin) * 60_000);
      setEndLocal(toLocalInputValue(end));
      return;
    }
    const placed = placeDurationAt(free, start, Math.max(5, durationMin));
    applyTimes(placed.start, placed.end);
    setPlaceHint(
      placed.fits
        ? null
        : `Horário não cabe nos intervalos livres (faltam ${formatDuration(
            Math.max(5, durationMin) -
              (placed.gap
                ? durationMinutes(placed.start, placed.gap.end)
                : 0),
          )}).`,
    );
  }

  function onEndTimeChange(time: string) {
    if (!time || !draftStart) return;
    const end = combineDayAndTime(selectedDay, time);
    if (end.getTime() <= draftStart.getTime()) {
      setEndLocal(toLocalInputValue(end));
      return;
    }
    applyTimes(draftStart, end);
    setPlaceHint(null);
  }

  function onTimelineRange(start: Date, end: Date) {
    applyTimes(start, end);
    setPlaceHint(null);
  }

  function clickFreeGap(gap: FreeInterval) {
    const need = Math.max(5, durationMin);
    const capacity = durationMinutes(gap.start, gap.end);
    if (capacity >= need) {
      applyTimes(gap.start, new Date(gap.start.getTime() + need * 60_000));
      setPlaceHint(null);
    } else {
      applyTimes(gap.start, gap.end);
      setPlaceHint(
        `Este intervalo tem só ${formatDuration(capacity)} — faltam ${formatDuration(need - capacity)} para a duração pedida.`,
      );
    }
  }

  const cells = monthGrid(viewMonth);
  const monthLabel = viewMonth.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
  const fits = scheduleOk;
  const dayTitle = selectedDay.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
  });
  const scheduleStatusLabel = scheduleOk
    ? "Horário livre"
    : startsInPast
      ? "Horário passado inválido"
      : "Conflito de horário";
  const scheduleSummary =
    draftValid && draftStart && draftEnd
      ? `${formatTime(draftStart)} – ${formatTime(draftEnd)} · ${formatDuration(
          durationMinutes(draftStart, draftEnd),
        )} · ${scheduleStatusLabel}`
      : null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal
      aria-labelledby="schedule-modal-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
        aria-label="Fechar"
        onClick={() => {
          if (!save.isPending) onClose();
        }}
      />
      <div className="relative flex max-h-[min(94vh,920px)] w-full max-w-5xl flex-col overflow-hidden rounded-[1.5rem] border border-line/70 bg-card shadow-[var(--shadow-card)]">
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
          <div>
            <h2
              id="schedule-modal-title"
              className="font-display text-2xl font-semibold tracking-tight text-text-strong"
            >
              {mode.kind === "create" ? "Agendar consulta" : "Reagendar consulta"}
            </h2>
            {patientLabel ? (
              <p className="mt-1 text-sm text-muted">{patientLabel}</p>
            ) : (
              <p className="mt-1 text-sm text-muted">
                Escolha o dia, a duração e o horário na linha do tempo.
              </p>
            )}
          </div>
          <button
            type="button"
            className="rounded-full p-2.5 text-muted transition duration-200 hover:bg-soft hover:text-text-strong"
            onClick={onClose}
            aria-label="Fechar"
            disabled={save.isPending}
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          <ErrorText>{error}</ErrorText>
          {agenda.error ? (
            <QueryErrorState
              message={authErrorMessage(agenda.error)}
              onRetry={() => void agenda.refetch()}
            />
          ) : null}

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(280px,360px)]">
            {/* Left: calendar + form */}
            <div className="space-y-5">
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    className="rounded-full p-2 text-text-strong transition hover:bg-soft"
                    onClick={() =>
                      setViewMonth(
                        new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1),
                      )
                    }
                    aria-label="Mês anterior"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <p className="font-semibold text-text-strong first-letter:uppercase">{monthLabel}</p>
                  <button
                    type="button"
                    className="rounded-full p-2 text-text-strong transition hover:bg-soft"
                    onClick={() =>
                      setViewMonth(
                        new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1),
                      )
                    }
                    aria-label="Próximo mês"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>

                <div className="mb-1.5 grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-muted">
                  {WEEKDAYS.map((d) => (
                    <div key={d}>{d}</div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {cells.map((d) => {
                    const key = toDateKey(d);
                    const inMonth = d.getMonth() === viewMonth.getMonth();
                    const count = byDay.get(key) ?? 0;
                    const selected = key === selectedKey;
                    const bg = densityColor(minutesByDay.get(key) ?? 0, WORKDAY_MINUTES);
                    const showTip = hoverKey === key;
                    const past = d.getTime() < todayStart;
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={past}
                        onClick={() => pickDay(d)}
                        onMouseEnter={() => setHoverKey(key)}
                        onMouseLeave={() => setHoverKey(null)}
                        className={`relative aspect-square rounded-xl text-sm font-semibold transition duration-200 ${
                          selected
                            ? "ring-2 ring-primary ring-offset-1 ring-offset-card"
                            : "hover:ring-1 hover:ring-primary/30"
                        } ${inMonth ? "text-text-strong" : "text-muted/50"} disabled:cursor-not-allowed disabled:opacity-40`}
                        style={{ backgroundColor: bg }}
                        title={`${count} consulta${count === 1 ? "" : "s"}`}
                      >
                        {d.getDate()}
                        {showTip ? (
                          <span className="pointer-events-none absolute -top-8 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-text-strong px-2.5 py-1 text-[11px] font-medium text-white shadow-[var(--shadow-soft)]">
                            {count === 0
                              ? "Livre"
                              : `${count} consulta${count === 1 ? "" : "s"}`}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 flex items-center gap-4 text-xs text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-3 w-3 rounded-md"
                      style={{ backgroundColor: densityColor(0, 1) }}
                    />
                    Livre
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-3 w-3 rounded-md"
                      style={{ backgroundColor: densityColor(1, 1) }}
                    />
                    Cheio
                  </span>
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-text-strong">Duração</p>
                <div className="flex flex-wrap gap-2">
                  {DURATION_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onDurationChange(String(m))}
                      className={`rounded-full border px-4 py-2 text-sm font-semibold transition duration-200 ${
                        durationMin === m
                          ? "border-primary bg-primary text-on-primary shadow-[var(--shadow-soft)]"
                          : "border-line bg-card text-muted hover:border-primary/40 hover:text-text-strong"
                      }`}
                    >
                      {m} min
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-text-strong">Início</span>
                  <span className="relative block">
                    <Clock3
                      size={16}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
                      aria-hidden
                    />
                    <input
                      type="time"
                      step={300}
                      className="date-input w-full rounded-2xl border border-input-border bg-input-bg py-2.5 pl-10 pr-4 text-sm text-text outline-none transition duration-200 focus:border-primary focus:ring-2 focus:ring-primary/20"
                      value={draftStart ? toTimeInputValue(draftStart) : ""}
                      onChange={(e) => onStartTimeChange(e.target.value)}
                    />
                  </span>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-text-strong">Término</span>
                  <span className="relative block">
                    <Clock3
                      size={16}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
                      aria-hidden
                    />
                    <input
                      type="time"
                      step={300}
                      className="date-input w-full rounded-2xl border border-input-border bg-input-bg py-2.5 pl-10 pr-4 text-sm text-text outline-none transition duration-200 focus:border-primary focus:ring-2 focus:ring-primary/20"
                      value={draftEnd ? toTimeInputValue(draftEnd) : ""}
                      onChange={(e) => onEndTimeChange(e.target.value)}
                    />
                  </span>
                </label>
              </div>

              <div className="space-y-3">
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-text-strong">Unidade</span>
                  <SoftSelect
                    aria-label="Unidade"
                    value={resolvedCareSiteId}
                    disabled={sitesForOrg.length === 0 || workplace.isLoading}
                    placeholder="Nenhuma unidade nesta organização"
                    options={
                      sitesForOrg.length === 0
                        ? []
                        : sitesForOrg.map((site) => ({
                            value: site.id,
                            label: site.name,
                            description: [site.city, orgName].filter(Boolean).join(" · ") || undefined,
                          }))
                    }
                    onChange={(id) => {
                      setUnitTouched(true);
                      setSelectedCareSiteId(id);
                    }}
                  />
                </label>
                {mode.kind === "create" ? (
                  <Field
                    label="Título (opcional)"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex: Retorno"
                  />
                ) : null}
              </div>

              {scheduleSummary ? (
                <p
                  className={`rounded-2xl border px-4 py-2.5 text-sm font-medium ${
                    scheduleOk
                      ? "border-success/25 bg-success-soft/50 text-success"
                      : startsInPast
                        ? "border-amber/30 bg-amber-soft/70 text-amber"
                        : "border-danger/25 bg-danger-soft/60 text-danger"
                  }`}
                >
                  {scheduleSummary}
                </p>
              ) : null}
              {placeHint ? <p className="text-xs text-muted">{placeHint}</p> : null}
              {draftValid && !scheduleOk ? (
                <p className={`text-sm ${startsInPast ? "text-amber" : "text-danger"}`}>
                  {startsInPast
                    ? "Horário passado inválido — escolha um horário a partir de agora."
                    : overlapsBusy
                      ? "Este intervalo sobrepõe outra consulta. Ajuste o horário para confirmar."
                      : fit && fit.shortfallMinutes > 0
                        ? `Não cabe no intervalo livre (faltam ${formatDuration(fit.shortfallMinutes)}).`
                        : "Escolha um horário dentro de um intervalo livre da agenda."}
                </p>
              ) : null}
            </div>

            {/* Right: day timeline */}
            <aside className="rounded-[1.25rem] border border-line/70 bg-soft/50 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-text-strong first-letter:uppercase">
                  {dayTitle}
                </h3>
                <Button
                  type="button"
                  variant="secondary"
                  className="!min-h-9 px-3.5 py-2 text-xs"
                  onClick={() =>
                    placeEarliest(selectedDay, Math.max(5, durationMin), free)
                  }
                >
                  Primeiro horário livre
                </Button>
              </div>

              {!agenda.isLoading &&
              !free.some((gap) => durationMinutes(gap.start, gap.end) >= Math.max(5, durationMin)) ? (
                <p className="mb-3 rounded-2xl border border-line/70 bg-card px-3 py-2 text-xs text-muted">
                  Sem horário livre de {formatDuration(Math.max(5, durationMin))} neste dia. Escolha outro dia
                  ou uma duração menor.
                </p>
              ) : null}
              {agenda.isLoading ? (
                <p className="text-sm text-muted">Carregando agenda…</p>
              ) : (
                <DayTimeline
                  day={selectedDay}
                  busy={busy.filter((b) => b.consultation.id !== excludeId)}
                  free={free}
                  draftStart={draftValid ? draftStart : null}
                  draftEnd={draftValid ? draftEnd : null}
                  fits={fits}
                  pastInvalid={startsInPast}
                  onPickFree={clickFreeGap}
                  onChangeRange={onTimelineRange}
                />
              )}
            </aside>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line/70 px-5 py-4 sm:px-6">
          <Button type="button" variant="ghost" onClick={onClose} disabled={save.isPending}>
            Fechar
          </Button>
          <Button
            type="button"
            onClick={() => save.mutate()}
            disabled={save.isPending || !scheduleOk || !resolvedCareSiteId}
            title={
              !scheduleOk
                ? startsInPast
                  ? "Escolha um horário futuro"
                  : "Resolva o conflito de horário para agendar"
                : !resolvedCareSiteId
                  ? "Selecione a unidade"
                  : undefined
            }
          >
            {save.isPending
              ? "Salvando…"
              : mode.kind === "create"
                ? "Confirmar agendamento"
                : "Salvar novo horário"}
          </Button>
        </div>
      </div>
    </div>
  );
}

type DragKind = "move" | "resize-start" | "resize-end";

function DayTimeline({
  day,
  busy,
  free,
  draftStart,
  draftEnd,
  fits,
  pastInvalid,
  onPickFree,
  onChangeRange,
}: {
  day: Date;
  busy: BusyBlock[];
  free: FreeInterval[];
  draftStart: Date | null;
  draftEnd: Date | null;
  fits: boolean;
  pastInvalid: boolean;
  onPickFree: (gap: FreeInterval) => void;
  onChangeRange: (start: Date, end: Date) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    kind: DragKind;
    originY: number;
    startMin: number;
    endMin: number;
  } | null>(null);
  const onChangeRangeRef = useRef(onChangeRange);
  useEffect(() => {
    onChangeRangeRef.current = onChangeRange;
  });

  const { start: workStart, end: workEnd } = useMemo(() => workWindow(day), [day]);
  const totalMinutes = useMemo(
    () => (workEnd.getTime() - workStart.getTime()) / 60_000,
    [workStart, workEnd],
  );
  const height = (totalMinutes / 60) * PX_PER_HOUR;
  const workStartMin = useMemo(() => minutesFromMidnight(workStart), [workStart]);
  const workEndMin = useMemo(() => minutesFromMidnight(workEnd), [workEnd]);

  function topPct(d: Date) {
    const m = Math.max(0, minutesFromMidnight(d) - workStartMin);
    return (m / totalMinutes) * 100;
  }

  function heightPct(start: Date, end: Date) {
    const ms = Math.max(0, end.getTime() - start.getTime());
    return (ms / 60_000 / totalMinutes) * 100;
  }

  const yToMinutes = useCallback(
    (clientY: number) => {
      const el = trackRef.current;
      if (!el) return workStartMin;
      const rect = el.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
      const raw = workStartMin + ratio * totalMinutes;
      const snapped = Math.round(raw / SNAP_MINUTES) * SNAP_MINUTES;
      return Math.min(workEndMin, Math.max(workStartMin, snapped));
    },
    [totalMinutes, workStartMin, workEndMin],
  );

  function minutesToDate(mins: number) {
    return atMinutesOnDay(day, mins);
  }

  useEffect(() => {
    function onMove(e: PointerEvent) {
      const drag = dragRef.current;
      if (!drag) return;
      const cur = yToMinutes(e.clientY);
      const originMin = yToMinutes(drag.originY);
      const delta = cur - originMin;
      let startMin = drag.startMin;
      let endMin = drag.endMin;
      const dur = drag.endMin - drag.startMin;
      const now = new Date();
      const minStart =
        toDateKey(day) === toDateKey(now)
          ? Math.max(workStartMin, minutesFromMidnight(now))
          : workStartMin;

      if (drag.kind === "move") {
        startMin = drag.startMin + delta;
        endMin = startMin + dur;
        if (startMin < minStart) {
          startMin = minStart;
          endMin = startMin + dur;
        }
        if (endMin > workEndMin) {
          endMin = workEndMin;
          startMin = Math.max(minStart, endMin - dur);
        }
      } else if (drag.kind === "resize-start") {
        startMin = Math.min(cur, drag.endMin - SNAP_MINUTES);
        startMin = Math.max(minStart, startMin);
        endMin = drag.endMin;
      } else {
        endMin = Math.max(cur, drag.startMin + SNAP_MINUTES);
        endMin = Math.min(workEndMin, endMin);
        startMin = Math.max(minStart, drag.startMin);
      }

      const start = roundToMinutes(minutesToDate(startMin), SNAP_MINUTES);
      const end = roundToMinutes(minutesToDate(endMin), SNAP_MINUTES);
      if (end.getTime() > start.getTime()) onChangeRangeRef.current(start, end);
    }

    function onUp() {
      dragRef.current = null;
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [day, workStartMin, workEndMin, yToMinutes]);

  function onPointerDown(kind: DragKind, e: ReactPointerEvent) {
    if (!draftStart || !draftEnd) return;
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = {
      kind,
      originY: e.clientY,
      startMin: minutesFromMidnight(draftStart),
      endMin: minutesFromMidnight(draftEnd),
    };
  }

  const hours: number[] = [];
  for (let h = WORK_START_HOUR; h <= WORK_END_HOUR; h++) hours.push(h);

  const now = new Date();
  const pastEnd = new Date(
    Math.min(workEnd.getTime(), Math.max(workStart.getTime(), now.getTime())),
  );
  const showPastBand = pastEnd.getTime() > workStart.getTime();
  const pastCutoffMin = Math.max(workStartMin, minutesFromMidnight(pastEnd));

  return (
    <div className="flex gap-2 select-none">
      <div className="relative w-11 shrink-0 text-[11px] font-medium text-muted" style={{ height }}>
        {hours.map((h) => {
          const top = ((h * 60 - workStartMin) / totalMinutes) * 100;
          const hourPast = h * 60 < pastCutoffMin;
          return (
            <span
              key={h}
              className={`absolute right-0 -translate-y-1/2 tabular-nums ${
                hourPast ? "text-muted/45 line-through decoration-muted/40" : ""
              }`}
              style={{ top: `${top}%` }}
              title={hourPast ? "Horário já passou" : undefined}
            >
              {String(h).padStart(2, "0")}:00
            </span>
          );
        })}
      </div>

      <div
        ref={trackRef}
        className="relative min-w-0 flex-1 overflow-hidden rounded-2xl border border-line/60 bg-card"
        style={{ height }}
      >
        {hours.slice(0, -1).map((h) => {
          const top = ((h * 60 - workStartMin) / totalMinutes) * 100;
          return (
            <div
              key={h}
              className="pointer-events-none absolute inset-x-0 border-t border-line/50"
              style={{ top: `${top}%` }}
            />
          );
        })}

        {showPastBand ? (
          <div
            className="pointer-events-none absolute inset-x-0 z-[1] bg-[repeating-linear-gradient(-45deg,rgba(107,124,128,0.12),rgba(107,124,128,0.12)_6px,rgba(107,124,128,0.04)_6px,rgba(107,124,128,0.04)_12px)]"
            style={{
              top: `${topPct(workStart)}%`,
              height: `${heightPct(workStart, pastEnd)}%`,
            }}
            aria-hidden
          >
            <span className="absolute bottom-1 left-2 rounded-full bg-soft/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
              Passado
            </span>
          </div>
        ) : null}

        {/* Free gaps (já recortados para o futuro) */}
        {free.map((gap) => {
          const mins = durationMinutes(gap.start, gap.end);
          if (mins < 1) return null;
          return (
            <button
              key={`${gap.start.toISOString()}-${gap.end.toISOString()}`}
              type="button"
              onClick={() => onPickFree(gap)}
              className="absolute inset-x-1 z-[2] rounded-xl transition hover:bg-primary/5"
              style={{
                top: `${topPct(gap.start)}%`,
                height: `${heightPct(gap.start, gap.end)}%`,
                minHeight: mins < 20 ? 20 : undefined,
              }}
              title={`Livre ${formatTime(gap.start)}–${formatTime(gap.end)}`}
              aria-label={`Intervalo livre ${formatTime(gap.start)} até ${formatTime(gap.end)}`}
            />
          );
        })}

        {busy.map((b) => {
          const start = new Date(Math.max(b.start.getTime(), workStart.getTime()));
          const end = new Date(Math.min(b.end.getTime(), workEnd.getTime()));
          if (end <= start) return null;
          const mins = durationMinutes(start, end);
          const tone = busyTone(
            b.consultation.patientId || b.consultation.id || b.consultation.patientName || "x",
          );
          const label =
            b.consultation.patientName || b.consultation.title || "Paciente";
          return (
            <div
              key={b.consultation.id}
              className="pointer-events-none absolute inset-x-1.5 z-[3] overflow-hidden rounded-xl px-2.5 py-1.5"
              style={{
                top: `${topPct(start)}%`,
                height: `${heightPct(start, end)}%`,
                minHeight: mins < 25 ? 22 : undefined,
                backgroundColor: tone.bg,
                border: `1px solid ${tone.border}`,
                color: tone.text,
              }}
            >
              <p className="truncate text-[11px] font-semibold">
                {formatTime(start)} {label}
              </p>
            </div>
          );
        })}

        {draftStart && draftEnd && draftEnd > draftStart ? (
          <div
            className={`absolute inset-x-1 z-[5] flex flex-col overflow-hidden rounded-xl shadow-[var(--shadow-soft)] ${
              fits
                ? "bg-primary text-on-primary"
                : pastInvalid
                  ? "border-2 border-amber bg-amber-soft/80 text-amber"
                  : "border-2 border-danger bg-danger/20 text-danger"
            }`}
            style={{
              top: `${topPct(draftStart)}%`,
              height: `${heightPct(draftStart, draftEnd)}%`,
              minHeight: 28,
              touchAction: "none",
            }}
          >
            <div
              className="flex h-2 cursor-ns-resize items-center justify-center opacity-70"
              onPointerDown={(e) => onPointerDown("resize-start", e)}
              title="Arrastar início"
            >
              <span className="h-0.5 w-7 rounded-full bg-white/70" />
            </div>
            <div
              className="flex min-h-0 flex-1 cursor-grab flex-col justify-center px-2.5 active:cursor-grabbing"
              onPointerDown={(e) => onPointerDown("move", e)}
            >
              <p className="truncate text-[11px] font-bold">
                {formatTime(draftStart)} a {formatTime(draftEnd)}{" "}
                {pastInvalid ? "Horário passado" : "Nova consulta"}
              </p>
            </div>
            <div
              className="flex h-2 cursor-ns-resize items-center justify-center opacity-70"
              onPointerDown={(e) => onPointerDown("resize-end", e)}
              title="Arrastar término"
            >
              <span className="h-0.5 w-7 rounded-full bg-white/70" />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
