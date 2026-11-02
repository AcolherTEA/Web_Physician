import type { AuthSession } from "@/stores/auth-store";

/** Nome do lock Web Locks API — um refresh por origem. */
export const AUTH_REFRESH_LOCK = "acolher-physician-auth-refresh";

type PersistedAuth = {
  state?: { session?: AuthSession | null };
  session?: AuthSession | null;
};

/** Lê a session gravada por outra aba (zustand persist). */
export function readPersistedSession(storageKey: string): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedAuth;
    return parsed.state?.session ?? parsed.session ?? null;
  } catch {
    return null;
  }
}

/**
 * Serializa refreshes entre abas. Prefer `navigator.locks`; senão executa direto
 * (o mutex in-memory da aba ainda evita corrida local).
 */
export async function withAuthRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (locks?.request) {
    return locks.request(AUTH_REFRESH_LOCK, fn);
  }
  return fn();
}
