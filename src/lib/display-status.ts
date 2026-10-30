import type { BadgeVariant } from "@/components/ui";

export function diaryFillLabel(status: string): string {
  if (status === "COMPLETE") return "Completo";
  if (status === "PARTIAL") return "Parcial";
  if (status === "PENDING") return "Pendente";
  return status || "Pendente";
}

/** Label com sufixo de atraso (badge / lista). */
export function diaryFillLabelWithLate(status: string, late: boolean): string {
  const base = diaryFillLabel(status);
  return late ? `${base} · atrasado` : base;
}

export function diaryFillBadge(status: string, late?: boolean): BadgeVariant {
  if (late) return "late";
  if (status === "COMPLETE") return "success";
  if (status === "PARTIAL") return "pending";
  return "muted";
}

export function adminStatusLabel(status: string): string {
  switch (status) {
    case "AS_PLANNED":
      return "Conforme prescrito";
    case "DIFFERENT":
      return "Dose diferente";
    case "SKIPPED":
      return "Pulada";
    case "ADHOC":
      return "Avulsa";
    default:
      return status;
  }
}

export function adminStatusBadge(status: string): BadgeVariant {
  switch (status) {
    case "AS_PLANNED":
      return "success";
    case "DIFFERENT":
      return "pending";
    case "SKIPPED":
      return "muted";
    case "ADHOC":
      return "default";
    default:
      return "default";
  }
}
