import { ACCENT } from '@/theme'
import type { Accent } from '../shared/tint'

/**
 * Makeup is rose, the logo's pink: berry belongs to clinics and violet to
 * barbershops, so a `colorKey` tint would clash. Defined here from the
 * consumer tokens, not as an API value.
 */
export const makeupAccent: Accent = () => ACCENT.pink
