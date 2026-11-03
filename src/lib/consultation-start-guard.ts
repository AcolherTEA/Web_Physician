import { formatDateTimePt, todayKeyFortaleza } from "@/lib/fortaleza-date";

const EARLY_MINUTES = 60;

/**
 * Exige confirmação se a consulta for em outro dia civil (Fortaleza)
 * ou mais de 60 minutos à frente.
 */
export function needsEarlyStartConfirm(
  scheduledAt: string | null | undefined,
  now = new Date(),
): boolean {
  if (!scheduledAt) return false;
  const start = new Date(scheduledAt);
  if (Number.isNaN(start.getTime())) return false;
  if (todayKeyFortaleza(start) !== todayKeyFortaleza(now)) return true;
  return start.getTime() - now.getTime() > EARLY_MINUTES * 60_000;
}

export function earlyStartDescription(scheduledAt: string): string {
  return `Esta consulta está marcada para ${formatDateTimePt(scheduledAt)}. Deseja iniciar mesmo assim?`;
}
