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
  CRISIS: {
    rank: 0,
    icon: Siren,
    variant: "crisis",
    path: "/analysis",
    label: (i) => plural(i.crisisCount7d, "crise", "crises"),
  },
  LOW_ADHERENCE: {
    rank: 1,
    icon: Pill,
    variant: "late",
    path: "/medications",
    label: (i) => plural(i.skippedMeds7d, "dose pulada", "doses puladas"),
  },
  LATE_DIARY: {
    rank: 2,
    icon: ClockAlert,
    variant: "pending",
    path: "/history",
    label: (i) => plural(i.lateDiaryCount, "registro atrasado", "registros atrasados"),
  },
  PENDING_CAREGIVER: {
    rank: 3,
    icon: UserRoundPlus,
    variant: "muted",
    path: "",
    label: () => "Cuidador pendente",
  },
};

/** Motivos de atenção do paciente (API /attention, últimos 7 dias), do mais ao menos grave. */
export function attentionReasons(item: AttentionItem): AttentionReason[] {
  return item.reasons
    .map((code) => REASONS[code])
    .filter((r): r is AttentionReason => !!r)
    .sort((a, b) => a.rank - b.rank);
}
