import { formatDate, type LocaleCode } from '@hawaleak/i18n'
import { useLanguageStore } from '@/store/useLanguageStore'

/** "15 ديسمبر" / "15 Dec": Western digits, Cairo wall-clock (ADR-048 / ADR-061). */
export function formatDay(
  iso: string,
  locale: LocaleCode = useLanguageStore.getState().language,
): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return formatDate(locale, d, 'medium').split(' ').slice(0, 2).join(' ')
}
