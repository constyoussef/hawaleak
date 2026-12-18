/**
 * Push texts (ADR-029, delivery-plan 12). A message is a template id plus ids
 * for the app to open; the text is fixed per template and language, so it can
 * never carry a name, phone, address or amount. `params` go into the data
 * payload only (never the text).
 */
export type PushApp = 'consumer' | 'business' | 'delivery'
export type PushLocale = 'ar' | 'en'

export type PushTemplateId =
  | 'delivery.offer.new'
  | 'delivery.offer.expired'
  | 'delivery.offer.cancelled'
  | 'delivery.task.assigned'
  | 'delivery.task.unassigned'
  | 'delivery.request.cancelled'
  | 'delivery.rider.approved'

/** Opaque ids only. */
export interface PushParams {
  requestId?: string
  offerId?: string
  taskId?: string
}

export interface PushMessage {
  id: PushTemplateId
  params?: PushParams
}

type Text = { title: string; body: string }

export const PUSH_TEMPLATES: Record<PushTemplateId, Record<PushLocale, Text>> = {
  'delivery.offer.new': {
    ar: { title: 'طلب توصيل جديد', body: 'افتح التطبيق للرد قبل انتهاء الوقت' },
    en: { title: 'New delivery offer', body: 'Open the app to answer before time runs out' },
  },
  'delivery.offer.expired': {
    ar: { title: 'انتهى وقت العرض', body: 'انتهت مهلة طلب التوصيل' },
    en: { title: 'Offer expired', body: 'The delivery offer ran out of time' },
  },
  'delivery.offer.cancelled': {
    ar: { title: 'تم إلغاء العرض', body: 'لم يعد طلب التوصيل متاحًا' },
    en: { title: 'Offer cancelled', body: 'The delivery offer is no longer available' },
  },
  'delivery.task.assigned': {
    ar: { title: 'تم تكليفك بمهمة', body: 'افتح التطبيق لعرض التفاصيل' },
    en: { title: 'You have a new run', body: 'Open the app for details' },
  },
  'delivery.task.unassigned': {
    ar: { title: 'تم سحب المهمة', body: 'لم تعد هذه المهمة لك' },
    en: { title: 'Run taken back', body: 'This run is no longer yours' },
  },
  'delivery.request.cancelled': {
    ar: { title: 'تم إلغاء الطلب', body: 'تم إلغاء مهمة التوصيل' },
    en: { title: 'Request cancelled', body: 'The delivery run was cancelled' },
  },
  'delivery.rider.approved': {
    ar: { title: 'تمت الموافقة على حسابك', body: 'يمكنك الآن استقبال طلبات التوصيل' },
    en: { title: 'Your account is approved', body: 'You can now receive delivery offers' },
  },
}

export function renderPush(message: PushMessage, locale: string): Text & { data: Record<string, string> } {
  const lang: PushLocale = locale === 'en' ? 'en' : 'ar'
  const data: Record<string, string> = { type: message.id }
  for (const [k, v] of Object.entries(message.params ?? {})) if (typeof v === 'string') data[k] = v
  return { ...PUSH_TEMPLATES[message.id][lang], data }
}
