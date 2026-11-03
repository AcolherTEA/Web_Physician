"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { AuthTokensResponse, UserSummary } from "@/lib/api/types";

export const AUTH_STORAGE_KEY = "acolher-physician-auth";

export type AuthSession = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user: UserSummary;
};

type AuthState = {
  session: AuthSession | null;
  hydrated: boolean;
  setHydrated: (value: boolean) => void;
  setSessionFromResponse: (data: AuthTokensResponse) => AuthSession;
  /** Atualiza session sem passar pela API (sync entre abas). */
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
          refreshToken: data.refreshToken,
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
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ session: state.session }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);

/** Espelha login/logout feitos em outra aba (evento `storage` não dispara na aba que gravou). */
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
      /* ignore corrupt payload */
    }
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
