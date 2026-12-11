import type { MyTransfer } from '@hawaleak/types'
import { GENERIC_ERROR, dateLabel } from './ownerClaims'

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

export function transferView(t: MyTransfer): TransferView {
  const incoming = t.direction === 'incoming'
  switch (t.status) {
    case 'REQUESTED':
      return incoming
        ? {
            label: 'عايزين ينقلولك ملكية المكان',
            helper: t.previousOwnerStays
              ? 'المالك الحالي هيفضل مشرف على المكان بعد النقل.'
              : 'المالك الحالي هيخرج من المكان بعد النقل.',
            tone: 'action',
            actions: ['accept', 'object'],
          }
        : {
            label: 'مستنيين رد اللي هتنقله له',
            helper: 'الملكية مش هتتغير غير لما يوافق وتعدي مهلة الانتظار.',
            tone: 'wait',
            actions: ['cancel'],
          }
    case 'ACCEPTED': {
      const when = t.completesAt ? dateLabel(new Date(t.completesAt)) : null
      return {
        label: when ? `هيتم النقل يوم ${when}` : 'اتقبل وفي مهلة انتظار',
        helper: 'لحد ما يتم النقل، أي طرف يقدر يعترض ويوقفه.',
        tone: 'wait',
        actions: ['object'],
      }
    }
    case 'DISPUTED':
      return {
        label: 'تحت مراجعة حواليك',
        helper: 'فريق حواليك هيراجع الطلب ويقرر. مفيش حاجة مطلوبة منك.',
        tone: 'wait',
        actions: [],
      }
    case 'COMPLETED':
      return { label: 'اتم النقل', helper: '', tone: 'good', actions: [] }
    default:
      return { label: 'اتلغى النقل', helper: '', tone: 'muted', actions: [] }
  }
}

/** The open ones are what the API sends; this guards a stale cache. */
export const isOpenTransfer = (t: Pick<MyTransfer, 'status'>) =>
  t.status === 'REQUESTED' || t.status === 'ACCEPTED' || t.status === 'DISPUTED'

type HttpError = { response?: { status?: number; data?: { code?: unknown } } } | null

/** A transfer action the API refused → the Arabic sentence to show. */
export function transferError(err: unknown): string {
  const res = (err as HttpError)?.response
  if (!res) return GENERIC_ERROR
  const code = typeof res.data?.code === 'string' ? res.data.code : ''
  switch (res.status) {
    case 400:
      return 'اكتب السبب الأول.'
    case 401:
      return 'الجلسة انتهت. ادخل بحسابك تاني.'
    case 404:
      return 'النقل ده مش موجود أو اتقفل.'
    case 409:
      if (code === 'TRANSFER_CLOSED') return 'النقل ده خلص أو اتقفل. حدّث الصفحة.'
      if (code === 'TRANSFER_CHANGED') return 'حالة النقل اتغيرت. حدّث الصفحة وجرّب تاني.'
      if (code === 'OWNER_CHANGED') return 'مالك المكان اتغيّر. النقل ده مبقاش صالح.'
      return 'حالة النقل اتغيرت. حدّث الصفحة وجرّب تاني.'
    case 429:
      return 'محاولات كتير. استنى شوية وجرّب تاني.'
    default:
      return GENERIC_ERROR
  }
}
