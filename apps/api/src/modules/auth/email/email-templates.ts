import type { EmailLocale } from './email-sender';

export type LoginCodeEmail = { subject: string; text: string; html: string };

const COPY = {
  en: {
    subject: (code: string) => `${code} is your Hawaleak code`,
    intro: 'Your Hawaleak sign-in code is:',
    note: 'It works for 10 minutes. If you did not ask for it, you can ignore this email.',
    dir: 'ltr',
    lang: 'en',
  },
  ar: {
    subject: (code: string) => `${code} هو رمز دخولك إلى حواليك`,
    intro: 'رمز دخولك إلى حواليك هو:',
    note: 'الرمز صالح لمدة 10 دقائق. إذا لم تطلبه فتجاهل هذه الرسالة.',
    dir: 'rtl',
    lang: 'ar',
  },
} as const;

/** Short email, the code large, no links. */
export function loginCodeEmail(code: string, locale: EmailLocale): LoginCodeEmail {
  const c = COPY[locale] ?? COPY.en;
  return {
    subject: c.subject(code),
    text: `${c.intro}\n\n${code}\n\n${c.note}\n`,
    html:
      `<div dir="${c.dir}" lang="${c.lang}" style="font-family:Arial,Helvetica,sans-serif;max-width:420px;margin:0 auto;padding:24px;color:#111">` +
      `<p style="font-size:16px;margin:0 0 16px">${c.intro}</p>` +
      `<p style="font-size:36px;font-weight:700;letter-spacing:8px;margin:0 0 16px;direction:ltr;text-align:${c.dir === 'rtl' ? 'right' : 'left'}">${code}</p>` +
      `<p style="font-size:13px;color:#555;margin:0">${c.note}</p></div>`,
  };
}
