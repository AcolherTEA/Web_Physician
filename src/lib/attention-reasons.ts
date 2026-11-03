import { ClockAlert, Pill, Siren, UserRoundPlus, type LucideIcon } from "lucide-react";

import type { BadgeVariant } from "@/components/ui";
import type { AttentionItem } from "@/lib/api/clinical";

export type AttentionReason = {
  /** Menor = mais grave; define a ordem e o destino do clique. */
  rank: number;
  icon: LucideIcon;
  variant: BadgeVariant;
  /** Sufixo da rota da ficha onde o médico resolve esse motivo. */
  path: string;
  label: (item: AttentionItem) => string;
};

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

const REASONS: Record<string, AttentionReason> = {
  CRISIS_DIARY: {
    rank: 0,
    icon: Siren,
    variant: "crisis",
    path: "/analysis",
    label: (i) => plural(i.crisisDiaryCount7d, "crise no diário", "crises no diário"),
  },
  CRISIS_ALERT: {
    rank: 1,
    icon: Siren,
    variant: "crisis",
    path: "/analysis",
    label: (i) => plural(i.crisisAlertCount7d, "alerta à rede", "alertas à rede"),
  },
  /** Compat: APIs antigas só enviavam CRISIS (alertas). Preferir DIARY/ALERT quando existirem. */
  CRISIS: {
    rank: 0,
    icon: Siren,
    variant: "crisis",
    path: "/analysis",
    label: (i) => {
      const diary = i.crisisDiaryCount7d ?? 0;
      const alerts = i.crisisAlertCount7d ?? 0;
      if (diary > 0 && alerts > 0) {
        return `${plural(diary, "crise no diário", "crises no diário")} · ${plural(
          alerts,
          "alerta",
          "alertas",
        )}`;
      }
      if (diary > 0) return plural(diary, "crise no diário", "crises no diário");
      if (alerts > 0) return plural(alerts, "alerta à rede", "alertas à rede");
      return "Crise";
    },
  },
  LOW_ADHERENCE: {
    rank: 2,
    icon: Pill,
    variant: "late",
    path: "/medications",
    label: (i) => plural(i.skippedMeds7d, "dose pulada", "doses puladas"),
  },
  LATE_DIARY: {
    rank: 3,
    icon: ClockAlert,
    variant: "pending",
    path: "/history",
    label: (i) => plural(i.lateDiaryCount, "registro atrasado", "registros atrasados"),
  },
  PENDING_CAREGIVER: {
    rank: 4,
    icon: UserRoundPlus,
    variant: "muted",
    path: "",
    label: () => "Cuidador pendente",
  },
};

/** Motivos de atenção do paciente (API /attention, últimos 7 dias), do mais ao menos grave. */
export function attentionReasons(item: AttentionItem): AttentionReason[] {
  const codes = item.reasons;
  const hasSplit = codes.includes("CRISIS_DIARY") || codes.includes("CRISIS_ALERT");
  return codes
    .filter((code) => !(hasSplit && code === "CRISIS"))
    .map((code) => REASONS[code])
    .filter((r): r is AttentionReason => !!r)
    .sort((a, b) => a.rank - b.rank);
}
