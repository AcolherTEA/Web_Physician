import type { Consultation } from "@/lib/api/consultations";

export const WORK_START_HOUR = 8;
export const WORK_END_HOUR = 18;
export const DEFAULT_DURATION_MINUTES = 60;
/** Suggested default when opening a free gap (capped by gap length). */
export const SUGGESTED_DURATION_MINUTES = 60;

export function startOfLocalDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function endOfLocalDay(d: Date) {
  const x = startOfLocalDay(d);
  x.setDate(x.getDate() + 1);
  return x;
}

export function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function toDateKey(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseDateKey(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function plannedEnd(c: Consultation): Date | null {
  if (c.scheduledEndAt) return new Date(c.scheduledEndAt);
  if (!c.scheduledAt) return null;
  return new Date(new Date(c.scheduledAt).getTime() + DEFAULT_DURATION_MINUTES * 60_000);
}

export function plannedStart(c: Consultation): Date | null {
  return c.scheduledAt ? new Date(c.scheduledAt) : null;
}

export type DayStats = {
  total: number;
  done: number;
  remaining: number;
  late: number;
  missed: number;
  cancelled: number;
};

export function dayStats(items: Consultation[], now = new Date()): DayStats {
  let done = 0;
  let remaining = 0;
  let late = 0;
  let missed = 0;
  let cancelled = 0;

  for (const c of items) {
    if (c.status === "CANCELLED") {
      cancelled += 1;
      continue;
    }
    if (c.status === "COMPLETED") {
      done += 1;
      continue;
    }
    if (c.status === "IN_PROGRESS") {
      remaining += 1;
      continue;
    }
    // SCHEDULED
    const end = plannedEnd(c);
    const start = plannedStart(c);
    if (end && end.getTime() < now.getTime()) {
      missed += 1;
      late += 1;
    } else if (start && start.getTime() < now.getTime() && end && end.getTime() >= now.getTime()) {
      late += 1;
      remaining += 1;
    } else {
      remaining += 1;
    }
  }

  return {
    total: items.length,
    done,
    remaining,
    late,
    missed,
    cancelled,
  };
}

export function countByDay(items: Consultation[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const c of items) {
    if (!c.scheduledAt || !occupiesSchedule(c)) continue;
    const key = toDateKey(new Date(c.scheduledAt));
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

export const WORKDAY_MINUTES = (WORK_END_HOUR - WORK_START_HOUR) * 60;

export function bookedMinutesByDay(items: Consultation[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const c of items) {
    const start = plannedStart(c);
    const end = plannedEnd(c);
    if (!start || !end || !occupiesSchedule(c)) continue;
    const key = toDateKey(start);
    map.set(key, (map.get(key) ?? 0) + durationMinutes(start, end));
  }
  return map;
}

export function densityColor(count: number, max: number) {
  // empty → cream; busy → soft coral → deep rose (calendar density)
  if (count <= 0 || max <= 0) return "rgb(252, 247, 240)";
  const t = Math.min(1, count / max);
  const r = Math.round(252 - t * (252 - 181));
  const g = Math.round(247 - t * (247 - 90));
  const b = Math.round(240 - t * (240 - 95));
  return `rgb(${r}, ${g}, ${b})`;
}

export type BusyBlock = { start: Date; end: Date; consultation: Consultation };

function occupiesSchedule(c: Consultation) {
  return c.status === "SCHEDULED" || c.status === "IN_PROGRESS";
}

export function busyBlocksForDay(items: Consultation[], day: Date): BusyBlock[] {
  const from = startOfLocalDay(day).getTime();
  const to = endOfLocalDay(day).getTime();
  return items
    .filter((c) => occupiesSchedule(c) && c.scheduledAt)
    .map((c) => {
      const start = plannedStart(c)!;
      const end = plannedEnd(c)!;
      return { start, end, consultation: c };
    })
    .filter((b) => b.start.getTime() < to && b.end.getTime() > from)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

export function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) {
  return aStart.getTime() < bEnd.getTime() && aEnd.getTime() > bStart.getTime();
}

/** True when [start, end) overlaps any active busy block (optional exclude). */
export function conflictsWithBusy(
  busy: BusyBlock[],
  start: Date,
  end: Date,
  excludeConsultationId?: string,
) {
  return busy.some(
    (b) =>
      b.consultation.id !== excludeConsultationId &&
      overlaps(start, end, b.start, b.end),
  );
}

export type FreeInterval = { start: Date; end: Date };

export function workWindow(day: Date) {
  const start = startOfLocalDay(day);
  start.setHours(WORK_START_HOUR, 0, 0, 0);
  const end = startOfLocalDay(day);
  end.setHours(WORK_END_HOUR, 0, 0, 0);
  return { start, end };
}

/** Free gaps inside the workday after subtracting busy blocks (and optional exclude). */
export function freeIntervalsForDay(
  day: Date,
  busy: BusyBlock[],
  excludeConsultationId?: string,
): FreeInterval[] {
  const { start: workStart, end: workEnd } = workWindow(day);
  const occupied = busy
    .filter((b) => b.consultation.id !== excludeConsultationId)
    .map((b) => ({
      start: new Date(Math.max(b.start.getTime(), workStart.getTime())),
      end: new Date(Math.min(b.end.getTime(), workEnd.getTime())),
    }))
    .filter((b) => b.end.getTime() > b.start.getTime())
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  const merged: { start: Date; end: Date }[] = [];
  for (const block of occupied) {
    const last = merged[merged.length - 1];
    if (last && block.start.getTime() <= last.end.getTime()) {
      last.end = new Date(Math.max(last.end.getTime(), block.end.getTime()));
    } else {
      merged.push({ start: new Date(block.start), end: new Date(block.end) });
    }
  }

  const free: FreeInterval[] = [];
  let cursor = workStart.getTime();
  for (const block of merged) {
    if (block.start.getTime() > cursor) {
      free.push({ start: new Date(cursor), end: new Date(block.start) });
    }
    cursor = Math.max(cursor, block.end.getTime());
  }
  if (cursor < workEnd.getTime()) {
    free.push({ start: new Date(cursor), end: new Date(workEnd) });
  }
  return free;
}

export function intervalContains(
  gap: FreeInterval,
  start: Date,
  end: Date,
) {
  return start.getTime() >= gap.start.getTime() && end.getTime() <= gap.end.getTime();
}

export function findContainingFreeInterval(
  free: FreeInterval[],
  start: Date,
  end: Date,
): FreeInterval | null {
  return free.find((g) => intervalContains(g, start, end)) ?? null;
}

/**
 * Recorta intervalos livres para depois de `now` (com tolerância de 1 min).
 * Usado para não oferecer/encaixar horários que já passaram.
 */
export function futureFreeIntervals(
  free: FreeInterval[],
  now = new Date(),
  toleranceMs = 60_000,
): FreeInterval[] {
  const cutoff = now.getTime() - toleranceMs;
  const out: FreeInterval[] = [];
  for (const gap of free) {
    if (gap.end.getTime() <= cutoff) continue;
    const startMs = Math.max(gap.start.getTime(), now.getTime());
    if (gap.end.getTime() - startMs < 60_000) continue;
    out.push({
      start: new Date(Math.max(gap.start.getTime(), now.getTime())),
      end: new Date(gap.end),
    });
  }
  return out;
}

/** Earliest free gap that can hold `durationMin`, placed at the start of that gap. */
export function earliestPlacement(
  free: FreeInterval[],
  durationMin: number,
): { start: Date; end: Date; gap: FreeInterval } | null {
  if (durationMin <= 0) return null;
  const needMs = durationMin * 60_000;
  for (const gap of free) {
    if (gap.end.getTime() - gap.start.getTime() >= needMs) {
      return {
        start: new Date(gap.start),
        end: new Date(gap.start.getTime() + needMs),
        gap,
      };
    }
  }
  return null;
}

/** Place `durationMin` starting at `preferredStart`, snapped into a free gap if possible. */
export function placeDurationAt(
  free: FreeInterval[],
  preferredStart: Date,
  durationMin: number,
): { start: Date; end: Date; gap: FreeInterval | null; fits: boolean } {
  const needMs = Math.max(1, durationMin) * 60_000;
  const gap =
    free.find(
      (g) =>
        preferredStart.getTime() >= g.start.getTime() &&
        preferredStart.getTime() < g.end.getTime(),
    ) ?? null;

  if (gap) {
    const start = new Date(
      Math.max(preferredStart.getTime(), gap.start.getTime()),
    );
    const end = new Date(start.getTime() + needMs);
    const fits = end.getTime() <= gap.end.getTime();
    return { start, end, gap, fits };
  }

  // Prefer nearest gap that can hold the duration; else clamp to preferred range.
  const capable = free.find((g) => g.end.getTime() - g.start.getTime() >= needMs);
  if (capable) {
    const start = new Date(capable.start);
    return {
      start,
      end: new Date(start.getTime() + needMs),
      gap: capable,
      fits: true,
    };
  }

  const end = new Date(preferredStart.getTime() + needMs);
  return { start: preferredStart, end, gap: null, fits: false };
}

export type FitStatus = {
  fits: boolean;
  /** Minutes short when the selection doesn't fit a free gap (0 if fits). */
  shortfallMinutes: number;
  /** Minutes of free room left in the containing gap after the selection. */
  slackMinutes: number;
  gap: FreeInterval | null;
};

export function fitStatus(
  free: FreeInterval[],
  start: Date,
  end: Date,
): FitStatus {
  const needed = durationMinutes(start, end);
  const gap = findContainingFreeInterval(free, start, end);
  if (gap) {
    return {
      fits: true,
      shortfallMinutes: 0,
      slackMinutes: durationMinutes(start, gap.end) - needed,
      gap,
    };
  }

  // Overlaps busy or spills past a gap: measure shortfall vs largest overlapping free remnant.
  const overlapping = free.filter((g) => overlaps(start, end, g.start, g.end));
  if (overlapping.length === 0) {
    return { fits: false, shortfallMinutes: needed, slackMinutes: 0, gap: null };
  }
  const best = overlapping.reduce((a, b) =>
    durationMinutes(a.start, a.end) >= durationMinutes(b.start, b.end) ? a : b,
  );
  const available = durationMinutes(
    new Date(Math.max(start.getTime(), best.start.getTime())),
    new Date(Math.min(end.getTime(), best.end.getTime())),
  );
  // Also consider full gap capacity if selection starts inside it
  const inside = free.find(
    (g) => start.getTime() >= g.start.getTime() && start.getTime() < g.end.getTime(),
  );
  const capacity = inside
    ? durationMinutes(start, inside.end)
    : durationMinutes(best.start, best.end);
  const shortfall = Math.max(0, needed - capacity);
  return {
    fits: false,
    shortfallMinutes: shortfall || Math.max(1, needed - available),
    slackMinutes: 0,
    gap: inside ?? best,
  };
}

export function durationMinutes(start: Date, end: Date) {
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 60_000));
}

export function roundToMinutes(d: Date, step = 5) {
  const x = new Date(d);
  const m = x.getMinutes();
  const rounded = Math.round(m / step) * step;
  x.setMinutes(rounded, 0, 0);
  if (rounded === 60) {
    x.setHours(x.getHours() + 1);
    x.setMinutes(0, 0, 0);
  }
  return x;
}

export function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return h === 1 ? "1 h" : `${h} h`;
  return `${h} h ${m} min`;
}

export function atMinutesOnDay(day: Date, minutes: number) {
  const d = startOfLocalDay(day);
  d.setHours(0, 0, 0, 0);
  return new Date(d.getTime() + minutes * 60_000);
}

export function toTimeInputValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function combineDayAndTime(day: Date, timeHHmm: string) {
  const [h, m] = timeHHmm.split(":").map(Number);
  const d = startOfLocalDay(day);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

export function formatTime(d: Date) {
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function minutesFromMidnight(d: Date) {
  return d.getHours() * 60 + d.getMinutes();
}

export function toLocalInputValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Parse `YYYY-MM-DDTHH:mm` as local wall time (avoids UTC ambiguity of `Date` parse). */
export function parseLocalInputValue(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value.trim());
  if (!m) return null;
  const d = new Date(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4]),
    Number(m[5]),
    0,
    0,
  );
  return Number.isNaN(d.getTime()) ? null : d;
}

export function monthGrid(viewMonth: Date) {
  const first = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1);
  const startPad = (first.getDay() + 6) % 7; // Monday=0
  const gridStart = addDays(first, -startPad);
  const cells: Date[] = [];
  for (let i = 0; i < 42; i++) cells.push(addDays(gridStart, i));
  return cells;
}
