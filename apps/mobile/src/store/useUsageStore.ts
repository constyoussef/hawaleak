import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

interface UsageState {
  /** The "إحصائيات الاستخدام" switch (ADR-049). On by default. */
  enabled: boolean
  /** Random per-install ID; null until the first event, and again after opting out. */
  installId: string | null
  setEnabled: (enabled: boolean) => void
  setInstallId: (installId: string | null) => void
}

/** Usage-analytics choice and install ID. Use `setUsageEnabled` (lib/usage) to switch, not `setEnabled`. */
export const useUsageStore = create<UsageState>()(
  persist(
    (set) => ({
      enabled: true,
      installId: null,
      setEnabled: (enabled) => set({ enabled }),
      setInstallId: (installId) => set({ installId }),
    }),
    {
      name: 'hawaleak-usage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ enabled: s.enabled, installId: s.installId }),
    },
  ),
)

/** Resolves once the saved choice has been read from storage. */
export function usageStoreHydrated(): Promise<void> {
  if (useUsageStore.persist.hasHydrated()) return Promise.resolve()
  return new Promise((resolve) => {
    const off = useUsageStore.persist.onFinishHydration(() => {
      off()
      resolve()
    })
  })
}
