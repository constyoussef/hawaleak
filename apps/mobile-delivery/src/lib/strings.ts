import { deliveryCatalogue } from '@/i18n/delivery'

const bound = deliveryCatalogue.bind('ar')

/** Compatibility facade backed by `@hawaleak/i18n` (`src/i18n/delivery.ts`). */
export const STR = {
  ...bound,
  queuedBanner: (n: number) => bound.queuedBanner({ n }),
  runStep: (n: number, total: number) => bound.runStep({ n, total }),
  problemReasons: [
    bound.problemReasons.r1,
    bound.problemReasons.r2,
    bound.problemReasons.r3,
    bound.problemReasons.r4,
  ] as const,
} as const

export const STATUS_LABEL: Record<string, string> = { ...bound.statusLabel }

/** The one next-action button per status. */
export const ACTION_LABEL = bound.actionLabel

export const SIGN_IN_ERRORS = bound.signInErrors
export type SignInFailure = keyof typeof SIGN_IN_ERRORS
