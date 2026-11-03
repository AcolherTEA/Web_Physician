import type { SaveMedicationBody } from "@/lib/api/clinical";

export type ScheduleMode = "FIXED_TIMES" | "TIMES_PER_DAY" | "EVERY_N_HOURS" | "PERIODS_OF_DAY";
export type PeriodOfDay = "MORNING" | "AFTERNOON" | "EVENING" | "NIGHT";

export const DOSE_UNITS = [
  { code: "MG", label: "mg" },
  { code: "ML", label: "ml" },
  { code: "G", label: "g" },
  { code: "MCG", label: "mcg" },
  { code: "DROP", label: "gotas" },
  { code: "CAPSULE", label: "cápsulas" },
  { code: "TABLET", label: "comprimidos" },
  { code: "SACHET", label: "sachês" },
  { code: "IU", label: "UI" },
  { code: "PUFF", label: "jatos" },
  { code: "OTHER", label: "outra" },
] as const;

export const SCHEDULE_OPTIONS: Array<{ value: ScheduleMode; label: string; hint: string }> = [
  {
    value: "EVERY_N_HOURS",
    label: "De X em X horas",
    hint: "Primeira dose + intervalo; demais horários calculados",
  },
  {
    value: "TIMES_PER_DAY",
    label: "X vezes ao dia",
    hint: "Distribui no dia a partir da 1ª dose",
  },
  {
    value: "PERIODS_OF_DAY",
    label: "Manhã / tarde / noite",
    hint: "Por período do dia",
  },
  {
    value: "FIXED_TIMES",
    label: "Horários fixos",
    hint: "Você define cada horário",
  },
];

export const PERIOD_OPTIONS: Array<{ code: PeriodOfDay; label: string; defaultTime: string }> = [
  { code: "MORNING", label: "Manhã", defaultTime: "08:00" },
  { code: "AFTERNOON", label: "Tarde", defaultTime: "14:00" },
  { code: "EVENING", label: "Entardecer", defaultTime: "18:00" },
  { code: "NIGHT", label: "Noite", defaultTime: "22:00" },
];

export type PrescriptionDraft = {
  key: string;
  name: string;
  doseAmount: string;
  doseUnit: string;
  notes: string;
  scheduleMode: ScheduleMode;
  intervalHours: number;
  timesPerDay: number;
  anchorTime: string;
  extraTimes: string;
  periods: PeriodOfDay[];
};

export function emptyPrescriptionDraft(): PrescriptionDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: "",
    doseAmount: "",
    doseUnit: "MG",
    notes: "",
    scheduleMode: "EVERY_N_HOURS",
    intervalHours: 8,
    timesPerDay: 2,
    anchorTime: "08:00",
    extraTimes: "",
    periods: ["MORNING", "NIGHT"],
  };
}

function normalizeTime(value: string) {
  const t = value.trim();
  if (!t) return "";
  const withSeconds = t.length === 5 ? `${t}:00` : t;
  return withSeconds.slice(0, 8);
}

function parseClock(value: string): { h: number; m: number } | null {
  const n = normalizeTime(value);
  const m = n.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return { h, m: min };
}

function formatClock(h: number, m: number) {
  return `${String(((h % 24) + 24) % 24).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function generateEveryHours(anchor: string, intervalHours: number): string[] {
  const parsed = parseClock(anchor);
  if (!parsed || intervalHours < 1) return [];
  const out: string[] = [];
  let h = parsed.h;
  const m = parsed.m;
  const start = formatClock(h, m);
  do {
    out.push(formatClock(h, m));
    h += intervalHours;
    if (out.length >= 24) break;
  } while (formatClock(h, m) !== start);
  return out;
}

export function suggestTimes(draft: PrescriptionDraft): string[] {
  const anchor = draft.anchorTime || "08:00";
  const extras = draft.extraTimes
    .split(/[,;\s]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => t.slice(0, 5));

  switch (draft.scheduleMode) {
    case "EVERY_N_HOURS":
      return generateEveryHours(anchor, draft.intervalHours || 8);
    case "TIMES_PER_DAY": {
      const n = Math.min(12, Math.max(1, draft.timesPerDay || 2));
      if (extras.length === n) return extras.map((t) => t.slice(0, 5));
      const step = Math.max(1, Math.floor(24 / n));
      return generateEveryHours(anchor, step).slice(0, n);
    }
    case "PERIODS_OF_DAY":
      return draft.periods.map((p) => {
        const def = PERIOD_OPTIONS.find((o) => o.code === p)?.defaultTime ?? "08:00";
        const override = extras.find((t) => {
          const hour = Number(t.slice(0, 2));
          if (p === "MORNING") return hour >= 5 && hour < 12;
          if (p === "AFTERNOON") return hour >= 12 && hour < 17;
          if (p === "EVENING") return hour >= 17 && hour < 20;
          return hour >= 20 || hour < 5;
        });
        return (override ?? def).slice(0, 5);
      });
    case "FIXED_TIMES":
    default: {
      const times = [anchor.slice(0, 5), ...extras.filter((t) => t !== anchor.slice(0, 5))];
      return times.filter(Boolean);
    }
  }
}

export function scheduleModeLabel(mode?: string | null) {
  return SCHEDULE_OPTIONS.find((o) => o.value === mode)?.label ?? mode ?? "—";
}

const UNIT_LABEL_PATTERN = (() => {
  const labels = DOSE_UNITS.filter((u) => u.code !== "OTHER").map((u) =>
    u.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  return new RegExp(`(?:${labels.join("|")})$`, "i");
})();

/** Exibe dose com unidade (rótulo), sem duplicar se `dose` já trouxer o sufixo. */
export function formatDoseDisplay(
  dose?: string | null,
  doseUnit?: string | null,
): string {
  const amount = dose?.trim() ?? "";
  if (!amount) return "";
  if (UNIT_LABEL_PATTERN.test(amount)) return amount;
  const code = doseUnit?.trim().toUpperCase() ?? "";
  if (!code || code === "OTHER") return amount;
  const meta = DOSE_UNITS.find((u) => u.code === code);
  if (!meta) return amount;
  return `${amount} ${meta.label}`;
}

export function draftToSaveBody(
  draft: PrescriptionDraft,
  consultationId?: string,
): SaveMedicationBody {
  const amount = draft.doseAmount.trim();
  const unitMeta = DOSE_UNITS.find((u) => u.code === draft.doseUnit);
  const dose =
    amount && draft.doseUnit !== "OTHER" && unitMeta
      ? `${amount} ${unitMeta.label}`
      : amount || undefined;
  const anchor = normalizeTime(draft.anchorTime || "08:00");
  const suggested = suggestTimes(draft).map(normalizeTime);
  const base: SaveMedicationBody = {
    name: draft.name.trim(),
    dose,
    doseUnit: amount ? draft.doseUnit : undefined,
    notes: draft.notes.trim() || undefined,
    active: true,
    scheduleMode: draft.scheduleMode,
    anchorTime: anchor,
    consultationId,
  };

  if (draft.scheduleMode === "EVERY_N_HOURS") {
    return {
      ...base,
      intervalHours: draft.intervalHours || 8,
      times: suggested.length ? suggested : [anchor],
    };
  }
  if (draft.scheduleMode === "TIMES_PER_DAY") {
    const n = Math.min(12, Math.max(1, draft.timesPerDay || 2));
    return {
      ...base,
      timesPerDay: n,
      times: suggested.length ? suggested : [anchor],
    };
  }
  if (draft.scheduleMode === "PERIODS_OF_DAY") {
    return {
      ...base,
      periods: draft.periods,
      times: suggested.length ? suggested : [anchor],
    };
  }
  return {
    ...base,
    scheduleMode: "FIXED_TIMES",
    times: suggested.length ? suggested : [anchor],
  };
}
