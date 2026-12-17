import {
  createCatalogue,
  defineLocale,
  defineSource,
  useLocale,
  type LocaleCode,
} from '@hawaleak/i18n'
import { useLanguageStore } from '@/store/useLanguageStore'

/**
 * Times, weekdays, open/closed overrides and special days, shared by the
 * shop front and the branch hub (ADR-061 P3b-2). Weekdays are keyed by JS
 * weekday (0 = Sunday).
 */
export const ar = defineSource({
  am: 'ص',
  pm: 'م',
  weekdays: {
    d0: 'الأحد',
    d1: 'الاثنين',
    d2: 'الثلاثاء',
    d3: 'الأربعاء',
    d4: 'الخميس',
    d5: 'الجمعة',
    d6: 'السبت',
  },
  tomorrow: 'بكرة ',
  midnight: '{time} (نص الليل)',
  dayOff: 'إجازة',
  allDay: '24 ساعة',
  closed: 'مقفول',
  open: 'فاتح',
  listSeparator: ' ، ',
  rangeArrow: ' ← ',
  override: 'متسجل: {word} لحد {when}',
  until: {
    hour: 'ساعة',
    threeHours: '3 ساعات',
    endOfDay: 'لحد آخر النهارده',
  },
  exception: {
    pickDate: 'اختار التاريخ',
    endBeforeStart: 'تاريخ النهاية قبل تاريخ البداية',
    sameTimes: 'وقت الفتح والقفل مينفعش يبقوا نفس الوقت',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  am: 'AM',
  pm: 'PM',
  weekdays: {
    d0: 'Sunday',
    d1: 'Monday',
    d2: 'Tuesday',
    d3: 'Wednesday',
    d4: 'Thursday',
    d5: 'Friday',
    d6: 'Saturday',
  },
  tomorrow: 'tomorrow ',
  midnight: '{time} (midnight)',
  dayOff: 'Day off',
  allDay: '24 hours',
  closed: 'Closed',
  open: 'Open',
  listSeparator: ', ',
  rangeArrow: ' → ',
  override: 'Set: {word} until {when}',
  until: {
    hour: '1 hour',
    threeHours: '3 hours',
    endOfDay: 'Until end of day',
  },
  exception: {
    pickDate: 'Pick a date',
    endBeforeStart: 'The end date is before the start date',
    sameTimes: 'Opening and closing times cannot be the same',
  },
})

export const hoursCatalogue = createCatalogue(ar, { en })

export function getHours(
  locale: LocaleCode = useLanguageStore.getState().language,
) {
  return hoursCatalogue.bind(locale)
}

export function useHours() {
  const { locale } = useLocale()
  return hoursCatalogue.bind(locale)
}

/** A weekday's name (0 = Sunday). */
export const weekdayName = (day: number, locale?: LocaleCode): string =>
  (getHours(locale).weekdays as Record<string, string>)[`d${day}`] ??
  String(day)
