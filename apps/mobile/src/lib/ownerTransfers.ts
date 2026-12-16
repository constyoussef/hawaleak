import type { MyTransfer } from '@hawaleak/types'
import { dateLabel } from './ownerClaims'
import type { LocaleCode } from '@hawaleak/i18n'
import { currentLocale } from '@/i18n/current'
import { claimText } from '@/i18n/claimText'
import { errorText } from '@/i18n/errorText'

/**
 * Ownership transfers (P2.9) as the owner app shows them: the wording and
 * the actions each state allows. Arabic only (ADR-025). The server decides
 * what is allowed; this only hides buttons that could not work.
 */

export type TransferAction = 'accept' | 'object' | 'cancel'
export type TransferTone = 'wait' | 'action' | 'good' | 'muted'

export interface TransferView {
  label: string
  helper: string
  tone: TransferTone
  actions: TransferAction[]
}

/** The cooling-off the API applies after an acceptance, in hours (shown in the accept prompt). */
export const COOLING_OFF_HOURS = 72

export function transferView(t: MyTransfer, locale: LocaleCode = currentLocale()): TransferView {
  const c = claimText(locale).transfer
  const incoming = t.direction === 'incoming'
  switch (t.status) {
    case 'REQUESTED':
      return incoming
        ? {
            label: c.incoming,
            helper: t.previousOwnerStays
              ? c.incomingStays
              : c.incomingLeaves,
            tone: 'action',
            actions: ['accept', 'object'],
          }
        : {
            label: c.outgoing,
            helper: c.outgoingHelper,
            tone: 'wait',
            actions: ['cancel'],
          }
    case 'ACCEPTED': {
      const when = t.completesAt ? dateLabel(new Date(t.completesAt), locale) : null
      return {
        label: when ? c.acceptedOn({ when }) : c.accepted,
        helper: c.acceptedHelper,
        tone: 'wait',
        actions: ['object'],
      }
    }
    case 'DISPUTED':
      return {
        label: c.disputed,
        helper: c.disputedHelper,
        tone: 'wait',
        actions: [],
      }
    case 'COMPLETED':
      return { label: c.completed, helper: '', tone: 'good', actions: [] }
    default:
      return { label: c.cancelled, helper: '', tone: 'muted', actions: [] }
  }
}

/** The open ones are what the API sends; this guards a stale cache. */
export const isOpenTransfer = (t: Pick<MyTransfer, 'status'>) =>
  t.status === 'REQUESTED' || t.status === 'ACCEPTED' || t.status === 'DISPUTED'

type HttpError = { response?: { status?: number; data?: { code?: unknown } } } | null

/** A transfer action the API refused → the Arabic sentence to show. */
export function transferError(err: unknown, locale: LocaleCode = currentLocale()): string {
  const t = errorText(locale)
  const res = (err as HttpError)?.response
  if (!res) return t.generic
  const code = typeof res.data?.code === 'string' ? res.data.code : ''
  switch (res.status) {
    case 400:
      return t.transfer.reasonFirst
    case 401:
      return t.sessionEnded
    case 404:
      return t.transfer.notFound
    case 409:
      if (code === 'TRANSFER_CLOSED') return t.transfer.closed
      if (code === 'TRANSFER_CHANGED') return t.transfer.changed
      if (code === 'OWNER_CHANGED') return t.transfer.ownerChanged
      return t.transfer.changed
    case 429:
      return t.tooMany
    default:
      return t.generic
  }
}
