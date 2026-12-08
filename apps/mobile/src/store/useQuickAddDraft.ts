import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { PlaceType } from '@hawaleak/types'
import { DEFAULT_HOURS, type HoursForm } from '@/lib/hoursForm'

export interface QuickAddDraft {
  type?: PlaceType
  nameAr: string
  name: string
  lat?: number
  lng?: number
  accuracyM?: number
  /** Local photo not yet uploaded, or the uploaded public URL. */
  photoUri?: string
  photoUrl?: string
  phone: string
  whatsappSameAsPhone: boolean
  whatsapp: string
  hours: HoursForm
  hasDelivery: boolean
  hasBloodPressure: boolean
  hasBloodSugar: boolean
  cuisineType?: string
  offerings: string
  /** Restaurant menu photo: local uri not yet uploaded, or the uploaded URL. */
  menuUri?: string
  menuUrl?: string
}

export const EMPTY_DRAFT: QuickAddDraft = {
  nameAr: '',
  name: '',
  phone: '',
  whatsappSameAsPhone: true,
  whatsapp: '',
  hours: DEFAULT_HOURS,
  hasDelivery: false,
  hasBloodPressure: false,
  hasBloodSugar: false,
  offerings: '',
}

interface DraftState {
  draft: QuickAddDraft
  update: (patch: Partial<QuickAddDraft>) => void
  /** Clear after a successful save; keeps the type for the next place on the street. */
  reset: (keepType?: boolean) => void
}

/**
 * The quick-add form, persisted until a save succeeds — a dropped signal or
 * an app kill on the street loses nothing. (Not an offline queue.)
 */
export const useQuickAddDraft = create<DraftState>()(
  persist(
    (set) => ({
      draft: EMPTY_DRAFT,
      update: (patch) => set((s) => ({ draft: { ...s.draft, ...patch } })),
      reset: (keepType) => set((s) => ({ draft: { ...EMPTY_DRAFT, type: keepType ? s.draft.type : undefined } })),
    }),
    { name: 'hawaleak-quick-add-draft', storage: createJSONStorage(() => AsyncStorage) },
  ),
)
