import {
  createCatalogue,
  defineLocale,
  defineSource,
  useLocale,
  type LocaleCode,
} from '@hawaleak/i18n'
import { useLanguageStore } from '@/store/useLanguageStore'

/** The shop front (Today tab): sign, preview card and "needs you" list (ADR-061 P3b-2). */
export const ar = defineSource({
  text: {
    previewTitle: 'الناس شايفة محلك كده',
    needsTitle: 'محتاج منك',
    allGood: 'مفيش حاجة محتاجة منك دلوقتي.',
    name: 'الاسم',
    hours: 'المواعيد',
    phone: 'التليفون',
    delivery: 'التوصيل',
    photos: 'الصور',
    notSet: 'مش مكتوب',
    delivers: 'بيوصّل',
    noDelivery: 'مفيش توصيل',
    open24: 'مفتوح 24 ساعة',
    openNow: 'فاتح دلوقتي',
    closedNow: 'مقفول دلوقتي',
    edit: 'عدّل',
    viewOnly: 'صلاحيتك مشاهدة فقط، فتح وقفل المحل لصاحب النشاط أو المدير.',
    switchOpen: 'افتح المحل',
    switchClose: 'اقفل المحل',
    tapToChange: 'اضغط الزرار لتغيير الحالة لفترة',
    branch: 'الفرع اللي ظاهر في اللافتة',
    noHours: 'مفيش مواعيد',
    closedToday: 'مقفول النهارده',
    today: 'النهارده',
  },
  closesAt: 'بيقفل {when}',
  opensAt: 'بيفتح {when}',
  needs: {
    suspended: { title: 'نشاطك موقوف', hint: 'كلّم فريق حواليك عشان يرجع.' },
    rejected: { title: 'التوثيق اترفض', hint: 'كلّم فريق حواليك عشان تعرف السبب.' },
    pending: { title: 'التوثيق تحت المراجعة', hint: 'لسه محتاج مراجعة من فريق حواليك.' },
    hidden: { title: 'نشاطك مخفي عن الناس', hint: 'الناس مش شايفينه في البحث دلوقتي.' },
    override: { hint: 'رجّع للمواعيد العادية من الزرار فوق.' },
    photos: { title: 'مفيش صورة للمحل', hint: 'ضيف صورة عشان الناس تشوف محلك.' },
    phone: { title: 'مفيش رقم تليفون', hint: 'ضيف رقم عشان الناس تتصل بيك.' },
    hours: { title: 'مواعيد الشغل مش مكتوبة', hint: 'اكتب مواعيدك عشان الناس تعرف تيجي إمتى.' },
    landmark: { title: 'ضيف علامة تدل على المحل', hint: 'زي "جنب الجامع" عشان الناس توصلك أسرع.' },
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  text: {
    previewTitle: 'This is how people see your shop',
    needsTitle: 'Needs your attention',
    allGood: 'Nothing needs you right now.',
    name: 'Name',
    hours: 'Hours',
    phone: 'Phone',
    delivery: 'Delivery',
    photos: 'Photos',
    notSet: 'Not set',
    delivers: 'Delivers',
    noDelivery: 'No delivery',
    open24: 'Open 24 hours',
    openNow: 'Open now',
    closedNow: 'Closed now',
    edit: 'Edit',
    viewOnly: 'You have view-only access. The owner or an admin opens and closes the shop.',
    switchOpen: 'Open the shop',
    switchClose: 'Close the shop',
    tapToChange: 'Tap the button to change the status for a while',
    branch: 'Branch shown on the sign',
    noHours: 'No hours set',
    closedToday: 'Closed today',
    today: 'Today',
  },
  closesAt: 'Closes {when}',
  opensAt: 'Opens {when}',
  needs: {
    suspended: { title: 'Your business is suspended', hint: 'Contact the Hawaleak team to restore it.' },
    rejected: { title: 'Verification was rejected', hint: 'Contact the Hawaleak team to find out why.' },
    pending: { title: 'Verification under review', hint: 'Still waiting for a review by the Hawaleak team.' },
    hidden: { title: 'Your business is hidden', hint: 'People cannot find it in search right now.' },
    override: { hint: 'Return to regular hours with the button above.' },
    photos: { title: 'No photo of the shop', hint: 'Add a photo so people can see your shop.' },
    phone: { title: 'No phone number', hint: 'Add a number so people can call you.' },
    hours: { title: 'Opening hours are missing', hint: 'Add your hours so people know when to come.' },
    landmark: { title: 'Add a landmark near the shop', hint: 'Like "next to the mosque", so people find you faster.' },
  },
})

export const shopCatalogue = createCatalogue(ar, { en })

export function getShop(locale: LocaleCode = useLanguageStore.getState().language) {
  return shopCatalogue.bind(locale)
}

export function useShop() {
  const { locale } = useLocale()
  return shopCatalogue.bind(locale)
}
