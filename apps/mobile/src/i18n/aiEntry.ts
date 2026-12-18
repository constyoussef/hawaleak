import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

/**
 * Strings of the two entry points into the AI workspace (search and home),
 * on `@hawaleak/i18n` (ADR-061). `ar` is the source; `en` is typed against it.
 */
export const ar = defineSource({
  search: {
    title: 'مش لاقي اللي بتدور عليه؟',
    body: 'اسأل حوالَيك وهو يدوّر لك في الأماكن القريبة.',
    button: 'اسأل حوالَيك',
  },
  home: {
    title: 'اسأل حوالَيك',
    subtitle: 'قول محتاج إيه، وهو يدوّر لك.',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  search: {
    title: "Can't find what you're after?",
    body: 'Ask Hawaleak and it will look for you among nearby places.',
    button: 'Ask Hawaleak',
  },
  home: {
    title: 'Ask Hawaleak',
    subtitle: 'Say what you need and it will look for you.',
  },
})

export const aiEntryCatalogue = createCatalogue(ar, { en })

/** Today's strings: Arabic. */
export const aiEntry = aiEntryCatalogue.bind('ar')

/** Today's strings in the person's language. */
export function useAiEntryStrings() {
  const { locale } = useLocale()
  return aiEntryCatalogue.bind(locale)
}
