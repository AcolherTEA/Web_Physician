"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

const STORAGE_KEY = "acolher-physician-workplace";

type WorkplaceState = {
  organizationId: string | null;
  careSiteId: string | null;
  hydrated: boolean;
  setHydrated: (value: boolean) => void;
  setContext: (organizationId: string | null, careSiteId: string | null) => void;
  clearContext: () => void;
};

export const useWorkplaceStore = create<WorkplaceState>()(
  persist(
    (set) => ({
      organizationId: null,
      careSiteId: null,
      hydrated: false,
      setHydrated: (value) => set({ hydrated: value }),
      setContext: (organizationId, careSiteId) => set({ organizationId, careSiteId }),
      clearContext: () => set({ organizationId: null, careSiteId: null }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        organizationId: state.organizationId,
        careSiteId: state.careSiteId,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);
