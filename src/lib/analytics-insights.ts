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
  if (pct > 0) {
    return { text: `${label} +${pct}% no período`, tone: "up" };
  }
  return { text: `${label} ${pct}% no período`, tone: "down" };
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
