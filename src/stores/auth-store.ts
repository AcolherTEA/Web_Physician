"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { AuthTokensResponse, UserSummary } from "@/lib/api/types";

export const AUTH_STORAGE_KEY = "acolher-physician-auth";

/** Sessão no cliente — refresh fica só no cookie HttpOnly (AUTH-001). */
export type AuthSession = {
  accessToken: string;
  /** Sempre vazio no client após BFF; mantido por compat de tipo. */
  refreshToken: string;
  expiresAt: number;
  user: UserSummary;
};

type AuthState = {
  session: AuthSession | null;
  hydrated: boolean;
  setHydrated: (value: boolean) => void;
  setSessionFromResponse: (data: AuthTokensResponse) => AuthSession;
  setSession: (session: AuthSession | null) => void;
  clearSession: () => void;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      hydrated: false,
      setHydrated: (value) => set({ hydrated: value }),
      setSessionFromResponse: (data) => {
        const session: AuthSession = {
          accessToken: data.accessToken,
          refreshToken: "",
          expiresAt: Date.now() + (data.expiresIn ?? 0) * 1000,
          user: data.user,
        };
        set({ session });
        return session;
      },
      setSession: (session) => set({ session }),
      clearSession: () => set({ session: null }),
    }),
    {
      name: AUTH_STORAGE_KEY,
      storage: createJSONStorage(() => sessionStorage),
      // Não persistir refreshToken (sempre "").
      partialize: (state) => ({
        session: state.session
          ? {
              accessToken: state.session.accessToken,
              refreshToken: "",
              expiresAt: state.session.expiresAt,
              user: state.session.user,
            }
          : null,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);

/** Espelha login/logout feitos em outra aba. */
export function bindAuthStorageSync() {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key !== AUTH_STORAGE_KEY) return;
    if (event.newValue == null) {
      useAuthStore.getState().setSession(null);
      return;
    }
    try {
      const parsed = JSON.parse(event.newValue) as {
        state?: { session?: AuthSession | null };
      };
      const session = parsed.state?.session ?? null;
      useAuthStore.getState().setSession(session);
    } catch {
      /* ignore */
    }
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
