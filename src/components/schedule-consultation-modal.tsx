"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

import { Button, ErrorText, Field } from "@/components/ui";
import {
  SUGGESTED_DURATION_MINUTES,
  WORK_END_HOUR,
  WORK_START_HOUR,
  addDays,
  atMinutesOnDay,
  busyBlocksForDay,
  combineDayAndTime,
  countByDay,
  densityColor,
  durationMinutes,
  earliestPlacement,
  fitStatus,
  formatDuration,
  formatTime,
  freeIntervalsForDay,
  minutesFromMidnight,
  monthGrid,
  parseDateKey,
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

export function ScheduleConsultationModal({ open, mode, onClose, onDone }: Props) {
  const queryClient = useQueryClient();
  const session = useAuthStore((s) => s.session);
  const organizationId = useWorkplaceStore((s) => s.organizationId);
  const defaultCareSiteId = useWorkplaceStore((s) => s.careSiteId);
  const [viewMonth, setViewMonth] = useState(() => startOfLocalDay(new Date()));
  const [selectedKey, setSelectedKey] = useState(() => toDateKey(new Date()));
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const [startLocal, setStartLocal] = useState("");
  const [endLocal, setEndLocal] = useState("");
  const [durationMin, setDurationMin] = useState(SUGGESTED_DURATION_MINUTES);
  const [title, setTitle] = useState("");
  const [selectedCareSiteId, setSelectedCareSiteId] = useState("");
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
    enabled: open && !!session,
    staleTime: 60_000,
  });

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
    enabled: open,
  });

  const items = agenda.data ?? [];
  const byDay = useMemo(() => countByDay(items), [items]);
  const maxCount = useMemo(() => {
    let m = 0;
    for (const n of byDay.values()) m = Math.max(m, n);
    return Math.max(m, 1);
  }, [byDay]);

  const selectedDay = useMemo(() => parseDateKey(selectedKey), [selectedKey]);
  const busy = useMemo(
    () => busyBlocksForDay(items, selectedDay),
    [items, selectedDay],
  );
  const excludeId = mode?.kind === "reschedule" ? mode.consultation.id : undefined;
  const free = useMemo(
    () => freeIntervalsForDay(selectedDay, busy, excludeId),
    [selectedDay, busy, excludeId],
  );

  const draftStart = startLocal ? new Date(startLocal) : null;
  const draftEnd = endLocal ? new Date(endLocal) : null;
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

  const applyTimes = useCallback((start: Date, end: Date) => {
    setStartLocal(toLocalInputValue(start));
    setEndLocal(toLocalInputValue(end));
    setDurationMin(Math.max(5, durationMinutes(start, end)));
    setSelectedKey(toDateKey(start));
  }, []);

  const placeEarliest = useCallback(
    (day: Date, duration: number, dayFree?: FreeInterval[]) => {
      const gaps = dayFree ?? freeIntervalsForDay(
        day,
        busyBlocksForDay(items, day),
        excludeId,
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

  const modeKind = mode?.kind ?? null;
  const modePatientId = mode?.kind === "create" || mode?.kind === "reschedule" ? mode.patientId : null;
  const modeConsultationId = mode?.kind === "reschedule" ? mode.consultation.id : null;
  const modeConsultationCareSiteId =
    mode?.kind === "reschedule" ? mode.consultation.careSiteId ?? null : null;
  const modeConsultationScheduledAt =
    mode?.kind === "reschedule" ? mode.consultation.scheduledAt ?? null : null;
  const modeConsultationScheduledEndAt =
    mode?.kind === "reschedule" ? mode.consultation.scheduledEndAt ?? null : null;
  const modeConsultationTitle =
    mode?.kind === "reschedule"
      ? mode.consultation.title ?? ""
      : mode?.kind === "create"
        ? mode.title ?? ""
        : "";
  const wasOpenRef = useRef(false);
  const unitTouchedRef = useRef(false);

  // Initialize form once when the modal opens (not on every parent re-render)
  useEffect(() => {
    if (!open || !modeKind) {
      wasOpenRef.current = false;
      unitTouchedRef.current = false;
      return;
    }
    const justOpened = !wasOpenRef.current;
    wasOpenRef.current = true;
    if (!justOpened) return;

    setError(null);
    setPlaceHint(null);
    unitTouchedRef.current = false;

    // Always take the unit currently selected on the workplace bar
    const workplaceDefault = useWorkplaceStore.getState().careSiteId;

    if (modeKind === "reschedule" && modeConsultationScheduledAt) {
      const base = new Date(modeConsultationScheduledAt);
      const end = modeConsultationScheduledEndAt
        ? new Date(modeConsultationScheduledEndAt)
        : new Date(base.getTime() + SUGGESTED_DURATION_MINUTES * 60_000);
      setViewMonth(startOfLocalDay(new Date(base.getFullYear(), base.getMonth(), 1)));
      setSelectedKey(toDateKey(base));
      setStartLocal(toLocalInputValue(base));
      setEndLocal(toLocalInputValue(end));
      setDurationMin(Math.max(5, durationMinutes(base, end)));
      setTitle(modeConsultationTitle.trim());
      setSelectedCareSiteId(modeConsultationCareSiteId || workplaceDefault || "");
    } else {
      const today = startOfLocalDay(new Date());
      setViewMonth(startOfLocalDay(new Date(today.getFullYear(), today.getMonth(), 1)));
      setTitle(modeConsultationTitle);
      setDurationMin(SUGGESTED_DURATION_MINUTES);
      setSelectedKey(toDateKey(today));
      setStartLocal("");
      setEndLocal("");
      setSelectedCareSiteId(workplaceDefault || "");
    }
  }, [
    open,
    modeKind,
    modePatientId,
    modeConsultationId,
    modeConsultationCareSiteId,
    modeConsultationScheduledAt,
    modeConsultationScheduledEndAt,
    modeConsultationTitle,
  ]);

  // Sync from workplace bar until the user picks another unit in this modal
  useEffect(() => {
    if (!open || sitesForOrg.length === 0) return;
    const defaultId = defaultCareSiteId;
    const defaultValid = !!defaultId && sitesForOrg.some((s) => s.id === defaultId);
    const selectedValid = sitesForOrg.some((s) => s.id === selectedCareSiteId);

    if (!unitTouchedRef.current && defaultValid && selectedCareSiteId !== defaultId) {
      setSelectedCareSiteId(defaultId!);
      return;
    }
    if (!selectedValid) {
      setSelectedCareSiteId(defaultValid ? defaultId! : sitesForOrg[0].id);
      unitTouchedRef.current = false;
    }
  }, [open, sitesForOrg, defaultCareSiteId, selectedCareSiteId]);

  // Auto-place on open for create once agenda is ready
  useEffect(() => {
    if (!open || !mode || mode.kind !== "create") return;
    if (agenda.isLoading || !agenda.data) return;
    if (startLocal && endLocal) return;
    placeEarliest(parseDateKey(selectedKey), durationMin);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when agenda first ready
  }, [open, mode, agenda.isLoading, agenda.data]);

  const save = useMutation({
    mutationFn: async () => {
      if (!mode) throw new Error("Modo inválido");
      if (!startLocal || !endLocal) throw new Error("Informe início e fim.");
      const start = new Date(startLocal);
      const end = new Date(endLocal);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        throw new Error("Horários inválidos.");
      }
      if (end.getTime() <= start.getTime()) {
        throw new Error("O término deve ser depois do início.");
      }
      const siteId = selectedCareSiteId || defaultCareSiteId;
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
    if (!open) return;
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
  }, [open, save.isPending, onClose]);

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

  if (!open || !mode) return null;

  const cells = monthGrid(viewMonth);
  const monthLabel = viewMonth.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
  const fits = fit?.fits === true;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal
      aria-labelledby="schedule-modal-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        aria-label="Fechar"
        onClick={() => {
          if (!save.isPending) onClose();
        }}
      />
      <div className="relative flex max-h-[min(94vh,920px)] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-line bg-card shadow-2xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2
              id="schedule-modal-title"
              className="font-display text-xl font-semibold text-text-strong"
            >
              {mode.kind === "create" ? "Agendar consulta" : "Reagendar consulta"}
            </h2>
            <p className="mt-1 text-sm text-muted">
              Informe a duração para encaixar no primeiro horário livre, ou arraste na
              linha do tempo.
            </p>
          </div>
          <button
            type="button"
            className="rounded-xl p-2 text-muted transition hover:bg-soft hover:text-text-strong"
            onClick={onClose}
            aria-label="Fechar"
            disabled={save.isPending}
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <ErrorText>{error}</ErrorText>
          <ErrorText>{agenda.error ? authErrorMessage(agenda.error) : null}</ErrorText>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]">
            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  className="rounded-xl border border-line p-2 text-text-strong hover:bg-soft"
                  onClick={() =>
                    setViewMonth(
                      new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1),
                    )
                  }
                  aria-label="Mês anterior"
                >
                  <ChevronLeft size={18} />
                </button>
                <p className="font-semibold capitalize text-text-strong">{monthLabel}</p>
                <button
                  type="button"
                  className="rounded-xl border border-line p-2 text-text-strong hover:bg-soft"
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

              <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wide text-muted">
                {WEEKDAYS.map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {cells.map((d) => {
                  const key = toDateKey(d);
                  const inMonth = d.getMonth() === viewMonth.getMonth();
                  const count = byDay.get(key) ?? 0;
                  const selected = key === selectedKey;
                  const bg = densityColor(count, maxCount);
                  const showTip = hoverKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => pickDay(d)}
                      onMouseEnter={() => setHoverKey(key)}
                      onMouseLeave={() => setHoverKey(null)}
                      className={`relative aspect-square rounded-xl border text-sm font-semibold transition ${
                        selected
                          ? "border-primary ring-2 ring-primary/30"
                          : "border-line/80 hover:border-primary/50"
                      } ${inMonth ? "text-text-strong" : "text-muted/60"}`}
                      style={{ backgroundColor: bg }}
                      title={`${count} consulta${count === 1 ? "" : "s"}`}
                    >
                      {d.getDate()}
                      {showTip ? (
                        <span className="pointer-events-none absolute -top-8 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-text-strong px-2 py-1 text-[11px] font-medium text-white shadow-lg">
                          {count} consulta{count === 1 ? "" : "s"}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 flex items-center justify-between text-xs text-muted">
                <span>Menos consultas</span>
                <span
                  className="mx-2 h-2 flex-1 rounded-full"
                  style={{
                    background: "linear-gradient(90deg, #fff, #ff8a8c, #b53a3d)",
                  }}
                />
                <span>Mais consultas</span>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-text-strong">
                    Duração (min)
                  </span>
                  <input
                    type="number"
                    min={5}
                    step={5}
                    max={720}
                    className="w-full rounded-2xl border border-input-border bg-input-bg px-3 py-2.5 text-sm text-text outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                    value={durationMin || ""}
                    onChange={(e) => onDurationChange(e.target.value)}
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-text-strong">Início</span>
                  <input
                    type="time"
                    step={300}
                    className="w-full rounded-2xl border border-input-border bg-input-bg px-3 py-2.5 text-sm text-text outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                    value={draftStart ? toTimeInputValue(draftStart) : ""}
                    onChange={(e) => onStartTimeChange(e.target.value)}
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-text-strong">Término</span>
                  <input
                    type="time"
                    step={300}
                    className="w-full rounded-2xl border border-input-border bg-input-bg px-3 py-2.5 text-sm text-text outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                    value={draftEnd ? toTimeInputValue(draftEnd) : ""}
                    onChange={(e) => onEndTimeChange(e.target.value)}
                  />
                </label>
              </div>

              <div className="mt-2 flex flex-wrap gap-2">
                {[30, 45, 60, 90, 120].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onDurationChange(String(m))}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      durationMin === m
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-line bg-soft text-muted hover:border-primary/40"
                    }`}
                  >
                    {formatDuration(m)}
                  </button>
                ))}
                <Button
                  type="button"
                  variant="secondary"
                  className="px-2.5 py-1 text-xs"
                  onClick={() => placeEarliest(selectedDay, Math.max(5, durationMin), free)}
                >
                  Primeiro horário livre
                </Button>
              </div>

              <div className="mt-3 space-y-3">
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-text-strong">
                    Unidade · {orgName}
                  </span>
                  <select
                    className="w-full rounded-2xl border border-input-border bg-input-bg px-3 py-2.5 text-sm text-text outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                    value={selectedCareSiteId}
                    onChange={(e) => {
                      unitTouchedRef.current = true;
                      setSelectedCareSiteId(e.target.value);
                    }}
                    disabled={sitesForOrg.length === 0 || workplace.isLoading}
                  >
                    {sitesForOrg.length === 0 ? (
                      <option value="">Nenhuma unidade nesta organização</option>
                    ) : (
                      sitesForOrg.map((site) => (
                        <option key={site.id} value={site.id}>
                          {site.name}
                          {site.city ? ` · ${site.city}` : ""}
                        </option>
                      ))
                    )}
                  </select>
                </label>
                {mode.kind === "create" ? (
                  <Field
                    label="Título (opcional)"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Retorno, avaliação…"
                  />
                ) : null}
              </div>

              {placeHint ? (
                <p className="mt-3 text-xs text-muted">{placeHint}</p>
              ) : null}

              {draftValid && fit ? (
                <div
                  className={`mt-3 rounded-2xl border px-3 py-2 text-sm ${
                    fits
                      ? "border-success/30 bg-success-soft/50 text-success"
                      : "border-danger/30 bg-danger-soft/50 text-danger"
                  }`}
                >
                  {fits ? (
                    <>
                      Cabe no intervalo livre
                      {fit.gap
                        ? ` (${formatTime(fit.gap.start)}–${formatTime(fit.gap.end)})`
                        : ""}
                      {fit.slackMinutes > 0
                        ? ` · sobram ${formatDuration(fit.slackMinutes)}`
                        : ""}
                      .
                    </>
                  ) : (
                    <>
                      Não cabe neste espaço
                      {fit.shortfallMinutes > 0
                        ? ` — faltam ${formatDuration(fit.shortfallMinutes)}`
                        : ""}
                      {fit.gap
                        ? ` (livre: ${formatTime(fit.gap.start)}–${formatTime(fit.gap.end)}, ${formatDuration(
                            durationMinutes(fit.gap.start, fit.gap.end),
                          )})`
                        : ""}
                      .
                    </>
                  )}
                </div>
              ) : null}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-text-strong">
                Linha do tempo ·{" "}
                {selectedDay.toLocaleDateString("pt-BR", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                })}
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                Arraste a seleção · alças para início/fim · verde = cabe · vermelho = falta
                tempo
              </p>

              {agenda.isLoading ? (
                <p className="mt-3 text-sm text-muted">Carregando agenda…</p>
              ) : (
                <DayTimeline
                  day={selectedDay}
                  busy={busy.filter((b) => b.consultation.id !== excludeId)}
                  free={free}
                  durationMin={Math.max(5, durationMin)}
                  draftStart={draftValid ? draftStart : null}
                  draftEnd={draftValid ? draftEnd : null}
                  fits={fits}
                  shortfallMinutes={fit?.shortfallMinutes ?? 0}
                  onPickFree={clickFreeGap}
                  onChangeRange={onTimelineRange}
                />
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line px-5 py-4">
          <Button type="button" variant="ghost" onClick={onClose} disabled={save.isPending}>
            Fechar
          </Button>
          <Button
            type="button"
            onClick={() => save.mutate()}
            disabled={save.isPending || !startLocal || !endLocal}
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
  durationMin,
  draftStart,
  draftEnd,
  fits,
  shortfallMinutes,
  onPickFree,
  onChangeRange,
}: {
  day: Date;
  busy: BusyBlock[];
  free: FreeInterval[];
  durationMin: number;
  draftStart: Date | null;
  draftEnd: Date | null;
  fits: boolean;
  shortfallMinutes: number;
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
  onChangeRangeRef.current = onChangeRange;

  const { start: workStart, end: workEnd } = workWindow(day);
  const totalMinutes = (workEnd.getTime() - workStart.getTime()) / 60_000;
  const height = (totalMinutes / 60) * PX_PER_HOUR;
  const workStartMin = minutesFromMidnight(workStart);
  const workEndMin = minutesFromMidnight(workEnd);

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

      if (drag.kind === "move") {
        startMin = drag.startMin + delta;
        endMin = startMin + dur;
        if (startMin < workStartMin) {
          startMin = workStartMin;
          endMin = startMin + dur;
        }
        if (endMin > workEndMin) {
          endMin = workEndMin;
          startMin = Math.max(workStartMin, endMin - dur);
        }
      } else if (drag.kind === "resize-start") {
        startMin = Math.min(cur, drag.endMin - SNAP_MINUTES);
        startMin = Math.max(workStartMin, startMin);
        endMin = drag.endMin;
      } else {
        endMin = Math.max(cur, drag.startMin + SNAP_MINUTES);
        endMin = Math.min(workEndMin, endMin);
        startMin = drag.startMin;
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

  return (
    <div className="mt-3 flex gap-2 select-none">
      <div className="relative w-12 shrink-0 text-[11px] font-medium text-muted" style={{ height }}>
        {hours.map((h) => {
          const top = ((h * 60 - workStartMin) / totalMinutes) * 100;
          return (
            <span
              key={h}
              className="absolute right-0 -translate-y-1/2 tabular-nums"
              style={{ top: `${top}%` }}
            >
              {String(h).padStart(2, "0")}:00
            </span>
          );
        })}
      </div>

      <div
        ref={trackRef}
        className="relative min-w-0 flex-1 overflow-hidden rounded-2xl border border-line bg-soft/30"
        style={{ height }}
      >
        {hours.slice(0, -1).map((h) => {
          const top = ((h * 60 - workStartMin) / totalMinutes) * 100;
          return (
            <div
              key={h}
              className="pointer-events-none absolute inset-x-0 border-t border-line/60"
              style={{ top: `${top}%` }}
            />
          );
        })}

        {busy.map((b) => {
          const start = new Date(Math.max(b.start.getTime(), workStart.getTime()));
          const end = new Date(Math.min(b.end.getTime(), workEnd.getTime()));
          if (end <= start) return null;
          const mins = durationMinutes(start, end);
          return (
            <div
              key={b.consultation.id}
              className="pointer-events-none absolute inset-x-1.5 z-[1] overflow-hidden rounded-xl border border-danger/25 bg-danger-soft px-2 py-1 shadow-sm"
              style={{
                top: `${topPct(start)}%`,
                height: `${heightPct(start, end)}%`,
                minHeight: mins < 25 ? 22 : undefined,
              }}
            >
              <p className="truncate text-[11px] font-semibold text-danger">
                {formatTime(start)}–{formatTime(end)}
              </p>
              {mins >= 35 ? (
                <p className="truncate text-[10px] text-danger/80">
                  {b.consultation.patientName || b.consultation.title || "Ocupado"}
                </p>
              ) : null}
            </div>
          );
        })}

        {free.map((gap) => {
          const mins = durationMinutes(gap.start, gap.end);
          if (mins < 1) return null;
          const canFit = mins >= durationMin;
          return (
            <button
              key={`${gap.start.toISOString()}-${gap.end.toISOString()}`}
              type="button"
              onClick={() => onPickFree(gap)}
              className={`absolute inset-x-1.5 z-[2] flex flex-col items-start justify-center overflow-hidden rounded-xl border border-dashed px-2 py-1 text-left transition ${
                canFit
                  ? "border-success/45 bg-success-soft/40 hover:bg-success-soft/70"
                  : "border-danger/35 bg-danger-soft/25 hover:bg-danger-soft/40"
              }`}
              style={{
                top: `${topPct(gap.start)}%`,
                height: `${heightPct(gap.start, gap.end)}%`,
                minHeight: mins < 20 ? 20 : undefined,
              }}
              title={
                canFit
                  ? `Livre ${formatTime(gap.start)}–${formatTime(gap.end)} · cabe ${formatDuration(durationMin)}`
                  : `Livre ${formatTime(gap.start)}–${formatTime(gap.end)} · faltam ${formatDuration(durationMin - mins)}`
              }
            >
              {mins >= 25 ? (
                <>
                  <span
                    className={`text-[11px] font-semibold ${
                      canFit ? "text-success" : "text-danger"
                    }`}
                  >
                    {canFit ? "Livre" : "Curto"} · {formatTime(gap.start)}–
                    {formatTime(gap.end)}
                  </span>
                  {mins >= 40 ? (
                    <span
                      className={`text-[10px] ${canFit ? "text-success/80" : "text-danger/80"}`}
                    >
                      {canFit
                        ? `${formatDuration(mins)} · cabe a consulta`
                        : `só ${formatDuration(mins)} · faltam ${formatDuration(durationMin - mins)}`}
                    </span>
                  ) : null}
                </>
              ) : (
                <span
                  className={`text-[10px] font-semibold ${
                    canFit ? "text-success" : "text-danger"
                  }`}
                >
                  {canFit ? "Livre" : "Curto"}
                </span>
              )}
            </button>
          );
        })}

        {draftStart && draftEnd && draftEnd > draftStart ? (
          <div
            className={`absolute inset-x-1 z-[5] flex flex-col overflow-hidden rounded-xl border-2 shadow-md ${
              fits
                ? "border-success bg-success/25"
                : "border-danger bg-danger/25"
            }`}
            style={{
              top: `${topPct(draftStart)}%`,
              height: `${heightPct(draftStart, draftEnd)}%`,
              minHeight: 28,
              touchAction: "none",
            }}
          >
            <div
              className={`flex h-2.5 cursor-ns-resize items-center justify-center ${
                fits ? "bg-success/40" : "bg-danger/40"
              }`}
              onPointerDown={(e) => onPointerDown("resize-start", e)}
              title="Arrastar início"
            >
              <span className="h-0.5 w-8 rounded-full bg-white/80" />
            </div>
            <div
              className="flex min-h-0 flex-1 cursor-grab flex-col justify-center px-2 active:cursor-grabbing"
              onPointerDown={(e) => onPointerDown("move", e)}
            >
              <p
                className={`truncate text-[11px] font-bold ${
                  fits ? "text-success" : "text-danger"
                }`}
              >
                {formatTime(draftStart)}–{formatTime(draftEnd)} ·{" "}
                {formatDuration(durationMinutes(draftStart, draftEnd))}
              </p>
              {!fits && shortfallMinutes > 0 ? (
                <p className="truncate text-[10px] font-semibold text-danger">
                  Faltam {formatDuration(shortfallMinutes)}
                </p>
              ) : fits ? (
                <p className="truncate text-[10px] font-medium text-success/90">
                  Encaixa neste intervalo
                </p>
              ) : null}
            </div>
            <div
              className={`flex h-2.5 cursor-ns-resize items-center justify-center ${
                fits ? "bg-success/40" : "bg-danger/40"
              }`}
              onPointerDown={(e) => onPointerDown("resize-end", e)}
              title="Arrastar término"
            >
              <span className="h-0.5 w-8 rounded-full bg-white/80" />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
