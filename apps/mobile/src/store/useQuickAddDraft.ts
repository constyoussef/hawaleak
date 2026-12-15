import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { PlaceType } from '@hawaleak/types'
import type { AttributeDraft } from '@/lib/attributeForm'
import { BUILTIN_CATEGORIES, builtinCategory } from '@/lib/categories'
import { DEFAULT_HOURS, type HoursForm } from '@/lib/hoursForm'

export interface QuickAddDraft {
  /** The place's category (M1.2; before, a `type`). */
  categoryId?: string
  nameAr: string
  name: string
  lat?: number
  lng?: number
  /** Accuracy of the GPS fix, metres (the pin may have been panned since). */
  accuracyM?: number
  /** Where the GPS fix was, to tell whether the pin was panned away from it (BL1.6b). */
  fixLat?: number
  fixLng?: number
  /** How to find the door (optional; Arabic only in this app). */
  landmarkAr?: string
  accessNotesAr?: string
  /** Local photo not yet uploaded, or the uploaded public URL. */
  photoUri?: string
  photoUrl?: string
  phone: string
  whatsappSameAsPhone: boolean
  whatsapp: string
  hours: HoursForm
  hasDelivery: boolean
  /** The category's fields by key (see AttributeInputs). */
  attributes: AttributeDraft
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
  attributes: {},
  offerings: '',
}

/** A draft saved by a build from before M1.2 (type + three fixed fields). */
type LegacyDraft = Omit<QuickAddDraft, 'categoryId' | 'attributes'> & {
  type?: PlaceType
  hasBloodPressure?: boolean
  hasBloodSugar?: boolean
  cuisineType?: string
}

/** Carries an old draft over: type -> category, the fixed fields -> attributes. */
export function migrateDraft(old: LegacyDraft): QuickAddDraft {
  const { type, hasBloodPressure, hasBloodSugar, cuisineType, ...rest } = old
  const attributes: AttributeDraft = {}
  if (hasBloodPressure) attributes.bloodPressure = true
  if (hasBloodSugar) attributes.bloodSugar = true
  if (cuisineType) {
    // Old drafts stored the Arabic label; the field stores the option value.
    const cuisine = BUILTIN_CATEGORIES.flatMap((c) => c.attributes).find((d) => d.key === 'cuisine')
    attributes.cuisine = cuisine?.options.find((o) => o.labelAr === cuisineType)?.value ?? cuisineType
  }
  return { ...EMPTY_DRAFT, ...rest, categoryId: type ? builtinCategory(type).id : undefined, attributes }
}

interface DraftState {
  draft: QuickAddDraft
  update: (patch: Partial<QuickAddDraft>) => void
  /** Clear after a successful save; keeps the category for the next place on the street. */
  reset: (keepCategory?: boolean) => void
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
      reset: (keepCategory) =>
        set((s) => ({ draft: { ...EMPTY_DRAFT, categoryId: keepCategory ? s.draft.categoryId : undefined } })),
    }),
    {
      name: 'hawaleak-quick-add-draft',
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
      migrate: (persisted, version) => {
        const state = persisted as { draft?: LegacyDraft }
        if (version < 1 && state?.draft) return { ...state, draft: migrateDraft(state.draft) } as DraftState
        return persisted as DraftState
      },
    },
  ),
)
