import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

/**
 * Bilingual strings for staff sign-in (`app/login.tsx`, ADR-061 P3a-1).
 */
export const ar = defineSource({
  title: 'دخول فريق العمل',
  subtitle: 'لإضافة الأماكن وتعديلها من الشارع.',
  emailLabel: 'البريد الإلكتروني',
  passwordLabel: 'كلمة المرور',
  submit: 'دخول',
  errors: {
    invalidCredentials: 'البريد أو كلمة المرور غير صحيحة، أو الحساب مش من فريق العمل.',
    network: 'تعذر الاتصال بالخادم. تأكد من الإنترنت وحاول تاني.',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  title: 'Team sign-in',
  subtitle: 'For adding and updating places on the ground.',
  emailLabel: 'Email',
  passwordLabel: 'Password',
  submit: 'Sign in',
  errors: {
    invalidCredentials: 'Incorrect email or password, or not a team account.',
    network: 'Could not reach the server. Check your connection and try again.',
  },
})

export const authCatalogue = createCatalogue(ar, { en })

export const authStrings = authCatalogue.bind('ar')

export function useAuthStrings() {
  const { locale } = useLocale()
  return authCatalogue.bind(locale)
}
