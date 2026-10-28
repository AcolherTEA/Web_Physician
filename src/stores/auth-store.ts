"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { AuthTokensResponse, UserSummary } from "@/lib/api/types";

const STORAGE_KEY = "acolher-physician-auth";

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
      clearSession: () => set({ session: null }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ session: state.session }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);
