const TZ = "America/Fortaleza";

/** Data civil yyyy-mm-dd em Fortaleza (sem ambiguidade UTC do toISOString). */
export function todayKeyFortaleza(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function daysAgoKeyFortaleza(days: number, now = new Date()): string {
  const ms = now.getTime() - days * 24 * 60 * 60 * 1000;
  return todayKeyFortaleza(new Date(ms));
}

export function formatDateTimePt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", {
    timeZone: TZ,
    dateStyle: "short",
    timeStyle: "short",
  });
}

export function formatDateKeyPt(yyyyMmDd: string): string {
  const m = String(yyyyMmDd).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return yyyyMmDd;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** Chave de dia civil Fortaleza a partir de Instant/ISO. */
export function dateKeyFortalezaFromIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return todayKeyFortaleza(d);
}
