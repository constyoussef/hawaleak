import {
  createCatalogue,
  defineLocale,
  defineSource,
  useLocale,
  type LocaleCode,
} from '@hawaleak/i18n'
import { useLanguageStore } from '@/store/useLanguageStore'

/**
 * Bilingual strings for Business auth screens (`sign-in`, `invite`) and shared
 * sheet/select UI chrome (ADR-061 P3b-2a).
 */
export const ar = defineSource({
  brandName: 'حواليك بيزنس',
  brandSubtitle: 'محلك قدام الناس',
  signIn: {
    phone: 'رقم الموبايل',
    password: 'كلمة السر',
    submit: 'تسجيل الدخول',
    submitting: 'جاري الدخول…',
    hasInvite: 'عندي كود دعوة',
    forgotButton: 'نسيت كلمة السر؟',
    forgotMessage:
      'مفيش استعادة لكلمة السر من التطبيق دلوقتي. كلّم الدعم على واتساب وهنساعدك.',
    expiredMessage: 'انتهت جلستك. سجّل الدخول تاني.',
  },
  signInErrors: {
    credentials: 'رقم الموبايل أو كلمة السر غير صحيحة.',
    noBusiness:
      'مفيش نشاط مربوط بالحساب ده. افتح تطبيق حواليك العادي، واختار «أنا صاحب مكان» عشان تطالب بنشاطك أو تضيفه، وبعدها ارجع هنا.',
    notOwner: 'الحساب ده مش حساب صاحب نشاط.',
    throttled: 'محاولات كتير. استنى دقيقة وجرّب تاني.',
    network: 'مفيش اتصال بالإنترنت. اتأكد من الشبكة وجرّب تاني.',
    update: 'لازم تحدّث التطبيق عشان تسجّل الدخول.',
    unknown: 'حصلت مشكلة. جرّب تاني.',
  },
  invite: {
    title: 'عندي كود دعوة',
    intro: 'ادخل الكود اللي صاحب النشاط بعتهولك، ورقم موبايلك وكلمة سر.',
    accountHint:
      'لو عندك حساب في حواليك بالفعل، استخدم نفس كلمة سرك. لو لأ، كلمة السر دي هتبقى كلمة سر حسابك الجديد (8 حروف على الأقل).',
    code: 'كود الدعوة',
    phone: 'رقم الموبايل',
    password: 'كلمة السر',
    submit: 'انضم للنشاط',
    busy: 'جاري الانضمام…',
    back: 'رجوع لتسجيل الدخول',
  },
  inviteErrors: {
    code: 'الكود غلط أو منتهي أو اتستخدم قبل كده. اطلب كود جديد من صاحب النشاط.',
    credentials: 'كلمة السر غلط لحساب الموبايل ده. لو عندك حساب استخدم كلمة سرك الحالية.',
    alreadyMember: 'أنت عضو في النشاط ده بالفعل. سجّل الدخول عادي.',
    throttled: 'محاولات كتير. استنى دقيقة وجرّب تاني.',
    network: 'مفيش اتصال بالإنترنت. اتأكد من الشبكة وجرّب تاني.',
    update: 'لازم تحدّث التطبيق عشان تسجّل الدخول.',
    unknown: 'حصلت مشكلة. جرّب تاني.',
  },
  ui: {
    close: 'إغلاق',
    cancel: 'إلغاء',
    confirm: 'تأكيد',
    choose: 'اختار',
    typeToConfirmPrompt: 'اكتب «{text}» للتأكيد',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  brandName: 'Hawaleak Business',
  brandSubtitle: 'Your shop, visible to everyone',
  signIn: {
    phone: 'Mobile number',
    password: 'Password',
    submit: 'Sign in',
    submitting: 'Signing in…',
    hasInvite: 'I have an invite code',
    forgotButton: 'Forgot password?',
    forgotMessage:
      'In-app password recovery is not available yet. Message support on WhatsApp and we will help you.',
    expiredMessage: 'Your session ended. Sign in again.',
  },
  signInErrors: {
    credentials: 'Mobile number or password is incorrect.',
    noBusiness:
      'No business is linked to this account. Open the main Hawaleak app, choose "I own a place" to claim or add your business, then come back here.',
    notOwner: 'This account is not a business owner account.',
    throttled: 'Too many attempts. Wait a minute and try again.',
    network: 'No internet connection. Check your network and try again.',
    update: 'Please update the app to sign in.',
    unknown: 'Something went wrong. Please try again.',
  },
  invite: {
    title: 'I have an invite code',
    intro: 'Enter the code sent by the business owner, your mobile number, and a password.',
    accountHint:
      'If you already have a Hawaleak account, use your current password. Otherwise, this will become your new password (at least 8 characters).',
    code: 'Invite code',
    phone: 'Mobile number',
    password: 'Password',
    submit: 'Join business',
    busy: 'Joining…',
    back: 'Back to sign in',
  },
  inviteErrors: {
    code: 'The code is invalid, expired, or already used. Ask the owner for a new one.',
    credentials:
      'Incorrect password for this mobile number. If you already have an account, use your current password.',
    alreadyMember: 'You are already a member of this business. Sign in normally.',
    throttled: 'Too many attempts. Wait a minute and try again.',
    network: 'No internet connection. Check your network and try again.',
    update: 'Please update the app to sign in.',
    unknown: 'Something went wrong. Please try again.',
  },
  ui: {
    close: 'Close',
    cancel: 'Cancel',
    confirm: 'Confirm',
    choose: 'Choose',
    typeToConfirmPrompt: 'Type "{text}" to confirm',
  },
})

export const businessAuthCatalogue = createCatalogue(ar, { en })

export function getBusinessAuth(
  locale: LocaleCode = useLanguageStore.getState().language,
) {
  return businessAuthCatalogue.bind(locale)
}

export function useBusinessAuth() {
  const { locale } = useLocale()
  return businessAuthCatalogue.bind(locale)
}
