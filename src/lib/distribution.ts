import { fieldShortLabel } from "@/lib/analytics-insights";
import type { OutcomeCatalogField, OutcomeCatalogItem } from "@/lib/api/clinical";
import type {
  AnalyticsFieldMeta,
  AnalyticsFrequencyPoint,
  AnalyticsMedicationSeries,
  AnalyticsSeriesPoint,
  PatientAnalytics,
} from "@/lib/api/patients";

export type DistributionSlice = {
  key: string;
  label: string;
  value: number;
  color: string;
  /** Itens agrupados nesta fatia (ex.: "Outros"), listados na legenda. */
  parts?: DistributionSlice[];
};

export type FieldDistribution = {
  fieldCode: string;
  label: string;
  total: number;
  summary: string;
  slices: DistributionSlice[];
};

export type OutcomeDistribution = {
  outcomeCode: string;
  outcomeName: string;
  accent: string;
  records: number;
  fields: FieldDistribution[];
};

/**
 * Família roxa do dashboard de saúde mental (sstech: #2F166E, #9747FF, #C9C7FF) como lado bom/neutro,
 * com coral/pêssego para o lado ruim — mantém a leitura clínica de "pior" nas escalas.
 */
const BAD_TO_GOOD = ["#F0605D", "#FFB38A", "#C9C7FF", "#9747FF", "#2F166E"];

/** Subconjuntos da rampa por quantidade de faixas (evita misturas turvas como amarelo + azul). */
const RAMP_PICKS: Record<number, number[]> = {
  1: [4],
  2: [0, 4],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 3, 4],
};

const GOOD = "#9747FF";
const BAD = "#F0605D";
const LAVENDER = "#C9C7FF";

const CATEGORICAL = [
  "#9747FF",
  "#2F166E",
  LAVENDER,
  "#14B8A6",
  "#5D3FD3",
  "#F0605D",
  "#7B3FCC",
  "#FFB38A",
  "#0B4F56",
  "#E4D4FF",
];

const UI_COLORS: Record<string, string> = {
  teal: "#14B8A6",
  green: "#10B981",
  amber: "#FFB38A",
  blue: "#5D3FD3",
  purple: "#9747FF",
  indigo: "#2F166E",
  red: "#F0605D",
};

/** Token de cor do catálogo (`purple`, `teal`…) → hex para CSS. */
export function resolveUiColor(token?: string | null, fallback = GOOD) {
  if (!token) return fallback;
  const key = token.trim().toLowerCase();
  if (key.startsWith("#")) return key;
  return UI_COLORS[key] ?? fallback;
}

/** Ordem clínica de leitura; desfechos fora da lista vão para o fim. */
const OUTCOME_ORDER = [
  "SLEEP",
  "FEEDING",
  "GI",
  "SOCIAL_COMMUNICATION",
  "BEHAVIORAL",
  "THERAPY",
  "SCHOOL_SUPPORT",
  "MEDICATION_OUTCOME",
  "MEDICATION_CHANGE",
  "CRISIS",
  "INTERCURRENCE",
];

/** Escalas em que um valor maior é pior para a criança. */
const HIGHER_IS_WORSE = new Set([
  "AWAKENING_COUNT",
  "DISCOMFORT_INTENSITY",
  "CRISIS_INTENSITY",
  "DURATION_BAND",
  "INTERCURRENCE_INTENSITY",
  "PROCESSED_DAYS",
  "SWEETS_DAYS",
]);

/** Se um valor maior na escala é melhor para a criança (falso para intensidade, ultraprocessados…). */
export function higherIsBetter(fieldCode: string) {
  return !HIGHER_IS_WORSE.has(fieldCode);
}

const YES_IS_GOOD = new Set([
  "GI_OK",
  "THERAPY_DONE",
  "SCHOOL_DAY_OK",
  "NOTICED_EFFECT",
  "CHANGE_BY_DOCTOR",
]);

const YES_IS_BAD = new Set([
  "HAD_AWAKENING",
  "HAD_NIGHTMARE",
  "HAD_DISCOMFORT",
  "MEDICATION_ISSUE",
  "STILL_ONGOING",
  "NEEDED_HELP",
  "SESSION_HARD",
  "INTERCURRENCE_FEVER",
  "INTERCURRENCE_FALL",
  "INTERCURRENCE_VOMIT",
  "SOUGHT_CARE",
]);

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mixHex(from: string, to: string, amount: number): string {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  return `#${a
    .map((c, i) => Math.round(c + (b[i] - c) * amount).toString(16).padStart(2, "0"))
    .join("")}`;
}

export function ordinalColors(count: number, higherIsBetter: boolean): string[] {
  const ramp = higherIsBetter ? BAD_TO_GOOD : [...BAD_TO_GOOD].reverse();
  const picks = RAMP_PICKS[count];
  if (picks) return picks.map((i) => ramp[i]);
  return Array.from({ length: count }, (_, i) => {
    const pos = (i / (count - 1)) * (ramp.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(ramp.length - 1, lo + 1);
    return mixHex(ramp[lo], ramp[hi], pos - lo);
  });
}

/**
 * Nomes de cada nível das escalas 1–5. O catálogo só nomeia os extremos (no app do cuidador a
 * família vê "1 (Muito ruim) … 5 (Muito bom)"); aqui usamos a leitura padrão da escala, sempre
 * junto do número escolhido. Duração da crise fica com termos neutros para não inventar minutos.
 */
const LEVEL_NAMES: Record<string, string[]> = {
  SLEEP_QUALITY: ["Muito ruim", "Ruim", "Regular", "Bom", "Muito bom"],
  AWAKENING_COUNT: ["1 vez", "2 vezes", "3 vezes", "4 vezes", "Muitas"],
  DISCOMFORT_INTENSITY: ["Leve", "Leve a moderada", "Moderada", "Forte", "Muito forte"],
  CRISIS_INTENSITY: ["Leve", "Leve a moderada", "Moderada", "Intensa", "Muito intensa"],
  INTERCURRENCE_INTENSITY: ["Leve", "Leve a moderada", "Moderada", "Intensa", "Muito intensa"],
  DURATION_BAND: ["Poucos minutos", "Curta", "Média", "Longa", "Mais de 1h"],
  SOCIABILITY: ["Muito baixa", "Baixa", "Regular", "Boa", "Muito boa"],
  COMMUNICATION: ["Muito baixa", "Baixa", "Regular", "Boa", "Muito boa"],
  INTERACTION_EASE: ["Muito difícil", "Difícil", "Regular", "Fácil", "Muito fácil"],
  ENGAGEMENT_LEVEL: ["Baixo", "Baixo a médio", "Médio", "Médio a alto", "Alto"],
  SCHOOL_DAY_LEVEL: ["Difícil", "Um pouco difícil", "Regular", "Bom", "Muito bom"],
};

/** Para campos novos no catálogo: "Muito X" … "Muito Y" vira X / Regular / Y no meio. */
function deriveLevelNames(
  min: number,
  max: number,
  minLabel?: string | null,
  maxLabel?: string | null,
): string[] | undefined {
  const strip = (label?: string | null) => label?.trim().match(/^muito\s+(.+)$/i)?.[1];
  const low = strip(minLabel);
  const high = strip(maxLabel);
  if (max - min !== 4 || !low || !high) return undefined;
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return [minLabel!.trim(), cap(low), "Regular", cap(high), maxLabel!.trim()];
}

function percent(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

function formatDecimal(value: number) {
  return value.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

type Bucket = { key: string; label: string; from: number; to: number };

/** "0 dias" → "dias", para rotular faixas intermediárias da mesma escala. */
function unitOf(endLabel: string | null | undefined, value: number) {
  const match = endLabel?.trim().match(/^(\d+)\s+(.+)$/);
  return match && Number(match[1]) === value ? match[2] : null;
}

function endpointLabel(value: number, endLabel: string | null | undefined) {
  if (!endLabel) return String(value);
  return endLabel.trim().startsWith(String(value)) ? endLabel : `${value} · ${endLabel}`;
}

function likertBuckets(
  min: number,
  max: number,
  minLabel?: string | null,
  maxLabel?: string | null,
  levelNames?: string[],
): Bucket[] {
  // Só reaproveita a unidade quando as duas pontas a compartilham ("0 dias" … "7 dias");
  // "1 vez" … "Muitas" não vira "2 vez".
  const minUnit = unitOf(minLabel, min);
  const unit = minUnit && minUnit === unitOf(maxLabel, max) ? minUnit : null;
  const plain = (v: number) => (unit ? `${v} ${unit}` : String(v));
  const names = levelNames?.length === max - min + 1 ? levelNames : undefined;
  const labelFor = (v: number) =>
    names
      ? endpointLabel(v, names[v - min])
      : v === min
        ? endpointLabel(v, minLabel)
        : v === max
          ? endpointLabel(v, maxLabel)
          : plain(v);

  if (max - min + 1 <= 6) {
    return Array.from({ length: max - min + 1 }, (_, i) => {
      const v = min + i;
      return { key: String(v), label: labelFor(v), from: v, to: v };
    });
  }

  // Escalas longas (ex.: 0–7 dias): extremos próprios + três faixas no meio.
  const interior = max - min - 1;
  const buckets: Bucket[] = [{ key: String(min), label: labelFor(min), from: min, to: min }];
  let cursor = min + 1;
  for (let i = 0; i < 3; i++) {
    const size = Math.floor(interior / 3) + (i < interior % 3 ? 1 : 0);
    if (size <= 0) continue;
    const from = cursor;
    const to = cursor + size - 1;
    buckets.push({
      key: `${from}-${to}`,
      label: from === to ? plain(from) : `${from}–${to}${unit ? ` ${unit}` : ""}`,
      from,
      to,
    });
    cursor = to + 1;
  }
  buckets.push({ key: String(max), label: labelFor(max), from: max, to: max });
  return buckets;
}

function likertDistribution(
  meta: AnalyticsFieldMeta,
  points: AnalyticsSeriesPoint[],
  catalogField?: OutcomeCatalogField,
): FieldDistribution | null {
  const values = points.map((p) => p.valueNumber).filter((v): v is number => v != null);
  if (values.length === 0) return null;
  const min = meta.likertMin ?? catalogField?.likertMin ?? Math.min(...values);
  const max = meta.likertMax ?? catalogField?.likertMax ?? Math.max(...values);
  const minLabel = catalogField?.likertMinLabel;
  const maxLabel = catalogField?.likertMaxLabel;
  const buckets = likertBuckets(
    min,
    max,
    minLabel,
    maxLabel,
    LEVEL_NAMES[meta.fieldCode] ?? deriveLevelNames(min, max, minLabel, maxLabel),
  );
  const colors = ordinalColors(buckets.length, !HIGHER_IS_WORSE.has(meta.fieldCode));
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  return {
    fieldCode: meta.fieldCode,
    label: fieldShortLabel(meta),
    total: values.length,
    summary: `Média ${formatDecimal(mean)} (${min}–${max})`,
    slices: buckets.map((b, i) => ({
      key: b.key,
      label: b.label,
      value: values.filter((v) => v >= b.from && v <= b.to).length,
      color: colors[i],
    })),
  };
}

function booleanDistribution(
  meta: AnalyticsFieldMeta,
  points: AnalyticsSeriesPoint[],
): FieldDistribution | null {
  const values = points.map((p) => p.valueBoolean).filter((v): v is boolean => v != null);
  if (values.length === 0) return null;
  const yes = values.filter(Boolean).length;
  const [yesColor, noColor] = YES_IS_GOOD.has(meta.fieldCode)
    ? [GOOD, BAD]
    : YES_IS_BAD.has(meta.fieldCode)
      ? [BAD, GOOD]
      : [GOOD, LAVENDER];
  return {
    fieldCode: meta.fieldCode,
    label: fieldShortLabel(meta),
    total: values.length,
    summary: `Sim em ${percent(yes, values.length)}%`,
    slices: [
      { key: "yes", label: "Sim", value: yes, color: yesColor },
      { key: "no", label: "Não", value: values.length - yes, color: noColor },
    ],
  };
}

function catalogFieldsByCode(catalog?: OutcomeCatalogItem[]) {
  const map = new Map<string, OutcomeCatalogField>();
  for (const outcome of catalog ?? []) {
    for (const question of outcome.questions ?? []) {
      for (const field of question.fields ?? []) {
        map.set(`${outcome.code}:${field.code}`, field);
      }
    }
  }
  return map;
}

function outcomeRank(code: string) {
  const idx = OUTCOME_ORDER.indexOf(code);
  return idx === -1 ? OUTCOME_ORDER.length : idx;
}

/** Uma distribuição (fatias) por campo LIKERT/BOOLEAN respondido no período, agrupada por desfecho. */
export function buildOutcomeDistributions(
  data: PatientAnalytics,
  catalog?: OutcomeCatalogItem[],
): OutcomeDistribution[] {
  const catalogFields = catalogFieldsByCode(catalog);
  const accents = new Map((catalog ?? []).map((o) => [o.code, UI_COLORS[o.uiColor ?? ""]]));

  const pointsByField = new Map<string, AnalyticsSeriesPoint[]>();
  const cyclesByOutcome = new Map<string, Set<string>>();
  for (const point of data.series) {
    const key = `${point.outcomeCode}:${point.fieldCode}`;
    const list = pointsByField.get(key) ?? [];
    list.push(point);
    pointsByField.set(key, list);
    const cycles = cyclesByOutcome.get(point.outcomeCode) ?? new Set<string>();
    cycles.add(point.cycleId);
    cyclesByOutcome.set(point.outcomeCode, cycles);
  }

  const groups = new Map<string, OutcomeDistribution>();
  for (const meta of data.fields) {
    const key = `${meta.outcomeCode}:${meta.fieldCode}`;
    const points = pointsByField.get(key) ?? [];
    const distribution =
      meta.fieldType === "LIKERT"
        ? likertDistribution(meta, points, catalogFields.get(key))
        : meta.fieldType === "BOOLEAN"
          ? booleanDistribution(meta, points)
          : null;
    if (!distribution) continue;
    const group = groups.get(meta.outcomeCode) ?? {
      outcomeCode: meta.outcomeCode,
      outcomeName: meta.outcomeName,
      accent: accents.get(meta.outcomeCode) ?? GOOD,
      records: cyclesByOutcome.get(meta.outcomeCode)?.size ?? 0,
      fields: [],
    };
    group.fields.push(distribution);
    groups.set(meta.outcomeCode, group);
  }

  return Array.from(groups.values()).sort(
    (a, b) =>
      outcomeRank(a.outcomeCode) - outcomeRank(b.outcomeCode) ||
      a.outcomeName.localeCompare(b.outcomeName, "pt-BR"),
  );
}

export function diaryFillSummary(frequency: AnalyticsFrequencyPoint[]) {
  const totals = frequency.reduce(
    (acc, f) => {
      acc.complete += f.complete;
      acc.partial += f.partial;
      acc.late += f.late;
      return acc;
    },
    { complete: 0, partial: 0, late: 0 },
  );
  const total = totals.complete + totals.partial;
  return {
    total,
    late: totals.late,
    latePct: percent(totals.late, total),
    slices: [
      { key: "complete", label: "Completos", value: totals.complete, color: GOOD },
      { key: "partial", label: "Parciais", value: totals.partial, color: LAVENDER },
    ] satisfies DistributionSlice[],
  };
}

export function adherenceSlices(medications: AnalyticsMedicationSeries[]): DistributionSlice[] {
  const totals = medications.reduce(
    (acc, m) => {
      acc.asPlanned += m.asPlanned;
      acc.different += m.different;
      acc.skipped += m.skipped;
      acc.adhoc += m.adhoc;
      return acc;
    },
    { asPlanned: 0, different: 0, skipped: 0, adhoc: 0 },
  );
  return [
    { key: "asPlanned", label: "Conforme prescrito", value: totals.asPlanned, color: GOOD },
    { key: "different", label: "Dose diferente", value: totals.different, color: "#FFB38A" },
    { key: "skipped", label: "Pulada", value: totals.skipped, color: BAD },
    { key: "adhoc", label: "Avulsa", value: totals.adhoc, color: LAVENDER },
  ];
}

export function recordsByOutcomeSlices(frequency: AnalyticsFrequencyPoint[]): DistributionSlice[] {
  const byOutcome = new Map<string, { name: string; value: number }>();
  for (const f of frequency) {
    const row = byOutcome.get(f.outcomeCode) ?? { name: f.outcomeName, value: 0 };
    row.value += f.complete + f.partial;
    byOutcome.set(f.outcomeCode, row);
  }
  const slices = Array.from(byOutcome.entries())
    .sort((a, b) => b[1].value - a[1].value)
    .map(([code, row], i) => ({
      key: code,
      label: row.name,
      value: row.value,
      color: CATEGORICAL[i % CATEGORICAL.length],
    }));
  return groupSmallSlices(slices);
}

const OTHERS_MIN_PCT = 0.05;
const OTHERS_COLOR = "#9CA3AF";

/** Junta fatias abaixo de 5% em "Outros" (só quando há mais de uma) para a pizza continuar legível. */
function groupSmallSlices(slices: DistributionSlice[]): DistributionSlice[] {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const small = slices.filter((s) => total > 0 && s.value / total < OTHERS_MIN_PCT);
  if (small.length < 2) return slices;
  return [
    ...slices.filter((s) => !small.includes(s)),
    {
      key: "others",
      label: "Outros",
      value: small.reduce((s, x) => s + x.value, 0),
      color: OTHERS_COLOR,
      parts: small,
    },
  ];
}
