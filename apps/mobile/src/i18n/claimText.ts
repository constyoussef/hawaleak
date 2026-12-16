import { createCatalogue, defineLocale, defineSource, type LocaleCode } from '@hawaleak/i18n'
import { currentLocale } from './current'

/** How claim and transfer states read in the owner screens (`lib/ownerClaims`, `lib/ownerTransfers`). */
export const ar = defineSource({
  claim: {
    PENDING: { label: 'في الانتظار', helper: 'وصلنا طلبك وهنبدأ مراجعته قريب.' },
    UNDER_REVIEW: { label: 'بيتراجع', helper: 'فريق حواليك بيراجع طلبك. ممكن نتصل بالرقم المسجل للمكان.' },
    MORE_INFO_REQUIRED: { label: 'محتاجين منك معلومة', helper: 'رد على سؤال الفريق عشان نكمل المراجعة.' },
    APPROVED: { label: 'اتقبل', helper: 'المكان بقى مربوط بحسابك.' },
    REJECTED: { label: 'اترفض', helper: 'الطلب ده اترفض.' },
    WITHDRAWN: { label: 'اتسحب', helper: 'انت سحبت الطلب ده.' },
  },
  transfer: {
    incoming: 'عايزين ينقلولك ملكية المكان',
    incomingStays: 'المالك الحالي هيفضل مشرف على المكان بعد النقل.',
    incomingLeaves: 'المالك الحالي هيخرج من المكان بعد النقل.',
    outgoing: 'مستنيين رد اللي هتنقله له',
    outgoingHelper: 'الملكية مش هتتغير غير لما يوافق وتعدي مهلة الانتظار.',
    acceptedOn: 'هيتم النقل يوم {when}',
    accepted: 'اتقبل وفي مهلة انتظار',
    acceptedHelper: 'لحد ما يتم النقل، أي طرف يقدر يعترض ويوقفه.',
    disputed: 'تحت مراجعة حواليك',
    disputedHelper: 'فريق حواليك هيراجع الطلب ويقرر. مفيش حاجة مطلوبة منك.',
    completed: 'اتم النقل',
    cancelled: 'اتلغى النقل',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  claim: {
    PENDING: { label: 'Waiting', helper: 'We got your request and will start reviewing it soon.' },
    UNDER_REVIEW: {
      label: 'In review',
      helper: 'The Hawaleak team is reviewing your request. We may call the place’s listed number.',
    },
    MORE_INFO_REQUIRED: { label: 'We need more info', helper: 'Answer the team’s question so we can finish the review.' },
    APPROVED: { label: 'Approved', helper: 'The place is now linked to your account.' },
    REJECTED: { label: 'Rejected', helper: 'This request was rejected.' },
    WITHDRAWN: { label: 'Withdrawn', helper: 'You withdrew this request.' },
  },
  transfer: {
    incoming: 'Someone wants to transfer this place to you',
    incomingStays: 'The current owner stays on as a manager after the transfer.',
    incomingLeaves: 'The current owner leaves the place after the transfer.',
    outgoing: 'Waiting for the new owner to answer',
    outgoingHelper: 'Ownership won’t change until they accept and the waiting period ends.',
    acceptedOn: 'The transfer happens on {when}',
    accepted: 'Accepted, in the waiting period',
    acceptedHelper: 'Until the transfer happens, either side can object and stop it.',
    disputed: 'Under Hawaleak review',
    disputedHelper: 'The Hawaleak team will review and decide. Nothing is needed from you.',
    completed: 'Transfer completed',
    cancelled: 'Transfer cancelled',
  },
})

export const claimCatalogue = createCatalogue(ar, { en })

/** Claim and transfer wording in `locale` (default: the saved language). */
export const claimText = (locale: LocaleCode = currentLocale()) => claimCatalogue.bind(locale)
