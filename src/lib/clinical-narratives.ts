import type { PatientInsights } from "@/lib/api/clinical";
import type { PatientAnalytics } from "@/lib/api/patients";
import { fieldSeriesLabel, fieldShortLabel } from "@/lib/analytics-insights";

/** Sempre "flat": cartões são factuais; o médico interpreta. */
export type NarrativeTone = "up" | "down" | "flat";

export type NarrativeCard = {
  id: string;
  title: string;
  body: string;
  tone: NarrativeTone;
  href?: string;
};

type Input = {
  insights?: PatientInsights | null;
  analytics?: PatientAnalytics | null;
};

function pct(part: number, total: number) {
  if (total <= 0) return null;
  return Math.round((part / total) * 100);
}

function pctDelta(a: number, b: number) {
  const base = Math.abs(a) < 1e-6 ? 1 : a;
  return Math.round(((b - a) / Math.abs(base)) * 100);
}

function formatPctDelta(d: number) {
  if (d === 0) return "0%";
  return d > 0 ? `+${d}%` : `${d}%`;
}

function avg(values: number[]) {
  if (!values.length) return null;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

function halfWindows(values: number[]): { first: number[]; second: number[] } | null {
  if (values.length < 4) return null;
  const mid = Math.floor(values.length / 2);
  return { first: values.slice(0, mid), second: values.slice(-mid) };
}

function sumMapByDate(
  frequency: PatientAnalytics["frequency"],
  outcomeCode: string,
): { total: number; daysWith: number; series: number[] } {
  const byDate = new Map<string, number>();
  for (const f of frequency) {
    if (f.outcomeCode !== outcomeCode) continue;
    byDate.set(f.date, (byDate.get(f.date) ?? 0) + f.complete + f.partial);
  }
  let total = 0;
  let daysWith = 0;
  const series = Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, n]) => {
      total += n;
      if (n > 0) daysWith += 1;
      return n;
    });
  return { total, daysWith, series };
}

/** Cartões curtos com % e deltas — sem julgamento clínico. */
export function buildClinicalNarratives(input: Input): NarrativeCard[] {
  const cards: NarrativeCard[] = [];
  const { insights, analytics } = input;

  if (analytics) {
    const intensityPts = analytics.series
      .filter((p) => p.fieldCode === "CRISIS_INTENSITY" && p.valueNumber != null)
      .map((p) => ({ at: p.at, value: p.valueNumber as number }))
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((p) => p.value);
    const crisis = sumMapByDate(analytics.frequency, "CRISIS");
    if (crisis.total > 0 || intensityPts.length > 0) {
      const parts: string[] = [`${crisis.total} em ${crisis.daysWith}d`];
      const intHalves = halfWindows(intensityPts);
      if (intHalves) {
        const a = avg(intHalves.first);
        const b = avg(intHalves.second);
        if (a != null && b != null) {
          parts.push(`intensidade ${formatPctDelta(pctDelta(a, b))}`);
        }
      }
      const freqHalves = halfWindows(crisis.series);
      if (freqHalves) {
        const sumA = freqHalves.first.reduce((s, v) => s + v, 0);
        const sumB = freqHalves.second.reduce((s, v) => s + v, 0);
        parts.push(`freq. ${formatPctDelta(pctDelta(sumA || 0, sumB))}`);
      }
      cards.push({
        id: "crisis",
        title: "Crises",
        body: parts.join(" · ") + ".",
        tone: "flat",
      });
    }

    const inter = sumMapByDate(analytics.frequency, "INTERCURRENCE");
    if (inter.total > 0) {
      const parts: string[] = [`${inter.total} em ${inter.daysWith}d`];
      const halves = halfWindows(inter.series);
      if (halves) {
        const sumA = halves.first.reduce((s, v) => s + v, 0);
        const sumB = halves.second.reduce((s, v) => s + v, 0);
        parts.push(`freq. ${formatPctDelta(pctDelta(sumA || 0, sumB))}`);
      }
      cards.push({
        id: "intercurrence",
        title: "Intercorrências",
        body: parts.join(" · ") + ".",
        tone: "flat",
      });
    }

    const foodCodes = [
      "FRUITS_DAYS",
      "VEGETABLES_DAYS",
      "CEREALS_DAYS",
      "PROCESSED_DAYS",
      "PROTEINS_DAYS",
      "DAIRY_DAYS",
      "SWEETS_DAYS",
      "BEANS_DAYS",
    ];
    const foodRows: Array<{ label: string; avg: number }> = [];
    for (const code of foodCodes) {
      const meta = analytics.fields.find((f) => f.fieldCode === code);
      const pts = analytics.series
        .filter((p) => p.fieldCode === code && p.valueNumber != null)
        .map((p) => ({ at: p.at, value: p.valueNumber as number }))
        .sort((a, b) => a.at.localeCompare(b.at))
        .map((p) => p.value);
      if (!meta || pts.length < 2) continue;
      const mean = avg(pts);
      if (mean == null) continue;
      foodRows.push({ label: fieldShortLabel(meta), avg: mean });
    }
    if (foodRows.length >= 2) {
      const totalAvg = foodRows.reduce((s, r) => s + r.avg, 0);
      const ranked = [...foodRows]
        .map((r) => ({
          label: r.label,
          share: pct(r.avg, totalAvg) ?? 0,
        }))
        .sort((a, b) => b.share - a.share);
      const top = ranked.slice(0, 2);
      const bottom = ranked.slice(-2).reverse();
      cards.push({
        id: "feeding",
        title: "Alimentação",
        body:
          `mais ${top.map((r) => `${r.label} ${r.share}%`).join(", ")}` +
          ` · menos ${bottom.map((r) => `${r.label} ${r.share}%`).join(", ")}.`,
        tone: "flat",
      });
    }

    const anchorCodes = [
      "SLEEP_QUALITY",
      "SOCIABILITY",
      "COMMUNICATION",
      "DISCOMFORT_INTENSITY",
      "ENGAGEMENT_LEVEL",
      "FOOD_SELECTIVITY",
    ];
    let fieldCards = 0;
    for (const code of anchorCodes) {
      const meta = analytics.fields.find((f) => f.fieldCode === code);
      if (!meta) continue;
      const pts = analytics.series
        .filter((p) => p.fieldCode === code && p.valueNumber != null)
        .map((p) => ({ at: p.at, value: p.valueNumber as number }))
        .sort((a, b) => a.at.localeCompare(b.at))
        .map((p) => p.value);
      const halves = halfWindows(pts);
      if (!halves) continue;
      const a = avg(halves.first);
      const b = avg(halves.second);
      if (a == null || b == null) continue;
      cards.push({
        id: `field-${code}`,
        title: fieldSeriesLabel(meta).split(" · ")[0] ?? meta.outcomeName,
        body: `${fieldShortLabel(meta)} ${formatPctDelta(pctDelta(a, b))} (1ª→2ª metade).`,
        tone: "flat",
      });
      fieldCards += 1;
      if (fieldCards >= 3) break;
    }
  }

  if (insights?.medicationAdherence) {
    const m = insights.medicationAdherence;
    const den = m.asPlanned + m.skipped + m.different + m.adhoc;
    if (den > 0) {
      const asPlanned = pct(m.asPlanned, den) ?? 0;
      const skipped = pct(m.skipped, den) ?? 0;
      const different = pct(m.different, den) ?? 0;
      const adhoc = pct(m.adhoc, den) ?? 0;
      cards.push({
        id: "adherence",
        title: "Adesão à medicação",
        body: `${asPlanned}% conforme · ${skipped}% puladas · ${different}% diferente · ${adhoc}% avulsas.`,
        tone: "flat",
      });
    }
  }

  if (insights) {
    const crisisN = insights.crisisDiaryCount ?? 0;
    const alertN = insights.crisisAlertCount ?? 0;
    const interN = insights.intercurrenceCount ?? 0;
    if (!cards.some((c) => c.id === "crisis") && (crisisN > 0 || alertN > 0)) {
      cards.push({
        id: "crisis",
        title: "Crises",
        body: `${crisisN} no diário · ${alertN} alerta${alertN === 1 ? "" : "s"} à rede.`,
        tone: "flat",
      });
    }
    if (!cards.some((c) => c.id === "intercurrence") && interN > 0) {
      cards.push({
        id: "intercurrence",
        title: "Intercorrências",
        body: `${interN} no período.`,
        tone: "flat",
      });
    }
  }

  const priority = ["crisis", "intercurrence", "adherence", "feeding"];
  cards.sort((a, b) => {
    const ia = priority.indexOf(a.id);
    const ib = priority.indexOf(b.id);
    if (ia !== -1 || ib !== -1) {
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }
    return a.title.localeCompare(b.title, "pt-BR");
  });

  return cards.slice(0, 8);
}
