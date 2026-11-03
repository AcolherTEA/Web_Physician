export type NumericPoint = { at: string; value: number };

/** Rótulos genéricos no catálogo (ex. “Dias na semana”) — desambigua para o médico. */
const FOOD_DAY_LABELS: Record<string, string> = {
  FRUITS_DAYS: "Frutas",
  VEGETABLES_DAYS: "Verduras/legumes",
  CEREALS_DAYS: "Cereais",
  PROCESSED_DAYS: "Industrializados",
  PROTEINS_DAYS: "Proteínas",
  DAIRY_DAYS: "Leites e derivados",
  SWEETS_DAYS: "Doces",
  BEANS_DAYS: "Feijões",
};

export function fieldSeriesLabel(f: {
  outcomeName: string;
  fieldCode: string;
  fieldLabel: string;
}): string {
  const food = FOOD_DAY_LABELS[f.fieldCode];
  if (food) return `${f.outcomeName} · ${food} (dias/sem)`;
  return `${f.outcomeName} · ${f.fieldLabel}`;
}

/** Rótulo do campo dentro do próprio desfecho (sem repetir o nome do desfecho). */
export function fieldShortLabel(f: { fieldCode: string; fieldLabel: string }): string {
  return FOOD_DAY_LABELS[f.fieldCode] ?? f.fieldLabel;
}

/** Compare first vs second half of the series (or first/last 7 when ≥14 points). */
export function trendInsight(
  label: string,
  points: NumericPoint[],
  higherIsBetter = true,
): { text: string; tone: "up" | "down" | "flat" } | null {
  const sorted = [...points].sort((a, b) => a.at.localeCompare(b.at));
  if (sorted.length < 4) return null;

  const window = sorted.length >= 14 ? 7 : Math.floor(sorted.length / 2);
  const first = sorted.slice(0, window);
  const last = sorted.slice(-window);
  const avg = (arr: NumericPoint[]) =>
    arr.reduce((s, p) => s + p.value, 0) / Math.max(arr.length, 1);
  const a = avg(first);
  const b = avg(last);
  if (a === 0 && b === 0) return null;
  const base = Math.abs(a) < 1e-6 ? 1 : a;
  const pct = Math.round(((b - a) / Math.abs(base)) * 100);
  if (Math.abs(pct) < 3) {
    return { text: `${label} estável no período`, tone: "flat" };
  }
  const improved = pct > 0 === higherIsBetter;
  return {
    text: `${label} ${pct > 0 ? "+" : ""}${pct}% no período · ${improved ? "melhorou" : "piorou"}`,
    tone: improved ? "up" : "down",
  };
}

export function fillRate(fill: { expected: number; filled: number } | undefined) {
  if (!fill || fill.expected <= 0) return null;
  return Math.round((fill.filled / fill.expected) * 100);
}

export function rateInsight(label: string, numerator: number, denominator: number) {
  if (denominator <= 0) return null;
  const pct = Math.round((numerator / denominator) * 100);
  return { text: `${label} ${pct}%`, tone: "flat" as const };
}

export function beforeAfterMean(
  points: NumericPoint[],
  cutIsoDate: string,
): { before: number; after: number; deltaPct: number } | null {
  const before = points.filter((p) => p.at < cutIsoDate);
  const after = points.filter((p) => p.at >= cutIsoDate);
  if (before.length < 2 || after.length < 2) return null;
  const avg = (arr: NumericPoint[]) =>
    arr.reduce((s, p) => s + p.value, 0) / arr.length;
  const a = avg(before);
  const b = avg(after);
  const base = Math.abs(a) < 1e-6 ? 1 : a;
  const deltaPct = Math.round(((b - a) / Math.abs(base)) * 100);
  return { before: Math.round(a * 10) / 10, after: Math.round(b * 10) / 10, deltaPct };
}

/** "2026-10-04" → "04/10/2026" (ou "04/10" sem o ano). */
export function isoDayLabel(value: string, withYear = true): string {
  const iso = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!iso) return String(value);
  return withYear ? `${iso[3]}/${iso[2]}/${iso[1]}` : `${iso[3]}/${iso[2]}`;
}

function formatScore(value: number) {
  return value.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/**
 * Tendência em pontos da escala ("melhorou (2,9 → 3,6)"), não em %: são escalas ordinais.
 * Exige ≥6 respostas (com menos, começo × fim é ruído) e segue a direção clínica do campo:
 * `higherIsBetter=false` (ex.: intensidade de crise) faz uma subida contar como piora.
 */
export function scoreTrend(
  label: string,
  points: NumericPoint[],
  higherIsBetter = true,
): { text: string; tone: "up" | "down" | "flat" } | null {
  const sorted = [...points].sort((a, b) => a.at.localeCompare(b.at));
  if (sorted.length < 6) return null;
  const window = sorted.length >= 14 ? 7 : Math.floor(sorted.length / 2);
  const avg = (arr: NumericPoint[]) => arr.reduce((s, p) => s + p.value, 0) / arr.length;
  const a = avg(sorted.slice(0, window));
  const b = avg(sorted.slice(-window));
  const name = label.replace(/\?\s*$/, "");
  const change = `${formatScore(a)} → ${formatScore(b)}`;
  if (Math.abs(b - a) < 0.3) return { text: `${name}: estável (${change})`, tone: "flat" };
  const improved = higherIsBetter ? b > a : b < a;
  return {
    text: `${name}: ${improved ? "melhorou" : "piorou"} (${change})`,
    tone: improved ? "up" : "down",
  };
}
