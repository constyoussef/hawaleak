import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import type { Category } from '@hawaleak/types'
import { useLocale } from '@hawaleak/i18n'
import { Arc, Button, Text } from '@/components/ui'
import { useArea } from '@/hooks/useArea'
import { useWorldsSharedStrings } from '@/i18n/worldsShared'
import { definite } from '@/lib/plurals'
import { space } from '@/theme'
import type { Tint } from './tint'

/** How many places of a category the selected area has; undefined until the area is known. */
export function useCategoryCount(slug: string | undefined): number | undefined {
  const area = useArea()
  if (!area.data) return undefined
  return area.data.categories.find((c) => c.slug === slug)?.count ?? 0
}

/**
 * Whether to say "we are still collecting": the area count is 0 AND the list
 * has loaded and has no places. The count is cached for ten minutes, so a
 * place that exists must win over a stale zero.
 */
export function isCollecting({
  count,
  pending,
  loaded,
}: {
  count: number | undefined
  pending: boolean
  loaded: number
}): boolean {
  return count === 0 && !pending && loaded === 0
}

/**
 * The honest page of a category the area has no places for yet: it says we
 * are still collecting them, and offers search and what is open now instead.
 * Used by every world, so a category added in the admin works from day one.
 */
export function CollectingEmpty({ category, tint }: { category: Category; tint: Tint }) {
  const router = useRouter()
  const area = useArea()
  const { locale } = useLocale()
  const t = useWorldsSharedStrings()
  const place = locale === 'en' ? area.data?.nameEn || area.data?.nameAr : area.data?.nameAr
  const categoryWord =
    locale === 'en' ? category.pluralEn || category.pluralAr : definite(category.pluralAr)
  return (
    <View style={styles.box}>
      <Arc size={72} thickness={4} tint={tint.fg} dot={14} />
      <Text variant="heading" style={styles.center}>
        {place
          ? t.collectingTitleInPlace({ category: categoryWord, place })
          : t.collectingTitle({ category: categoryWord })}
      </Text>
      <Text variant="body" color="ink2" style={styles.center}>
        {t.collectingBody}
      </Text>
      <View style={styles.actions}>
        <Button label={t.search} icon="search" onPress={() => router.push('/search')} />
        <Button label={t.openNow} variant="secondary" icon="time-outline" onPress={() => router.push('/')} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingVertical: space.xxxl,
  },
  center: { textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm, marginTop: space.sm },
})
