import { useMemo } from 'react'
import { I18nManager, Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useLocale, type LocaleCode } from '@hawaleak/i18n'
import type { PublicPlace } from '@hawaleak/types'
import { Text, useCategoryAccent } from '@/components/ui'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { useHomeStrings } from '@/i18n/home'
import { displayName, distanceParts, isNightInCairo } from '@/lib/format'
import { closesText, NIGHT_LIMIT, showNightCard } from '@/lib/homeSections'
import { formatText } from '@/i18n/formatText'
import { radius, space, useTheme, useThemedStyles, withAlpha, type Theme } from '@/theme'

/**
 * At night (22:00-06:00), the nearest open pharmacies in a teal card. Renders
 * nothing by day or when no pharmacy is open.
 */
export function NightPharmaciesCard() {
  const s = useHomeStrings()
  const router = useRouter()
  const { locale } = useLocale()
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const accent = useCategoryAccent('teal')
  const night = isNightInCairo()
  const { data } = useBrowse({ category: 'pharmacy', openNow: true, pageSize: NIGHT_LIMIT }, { enabled: night })
  const places = useMemo(() => flattenBrowse(data).items.slice(0, NIGHT_LIMIT), [data])
  if (!showNightCard(places.length)) return null
  return (
    <View
      testID="home-night-card"
      style={[styles.card, { backgroundColor: accent.bg, borderColor: withAlpha(accent.fg, 0.3) }]}
    >
      <View style={styles.kicker}>
        <Ionicons name="moon" size={14} color={accent.fg} />
        <Text variant="caption" color="ink2">
          {s.night.kicker}
        </Text>
      </View>
      <Text variant="heading" accessibilityRole="header">
        {s.night.title}
      </Text>
      <View style={styles.rows}>
        {places.map((p) => (
          <NightRow key={p.id} place={p} locale={locale} onPress={() => router.push(`/place/${p.id}`)} />
        ))}
      </View>
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push('/category/pharmacy?openNow=1')}
        hitSlop={8}
        style={styles.all}
      >
        <Text variant="label" color="brandText">
          {s.night.all}
        </Text>
        <Ionicons name={I18nManager.isRTL ? 'arrow-back' : 'arrow-forward'} size={16} color={colors.brandText} />
      </Pressable>
    </View>
  )
}

function NightRow({
  place,
  locale,
  onPress,
}: {
  place: PublicPlace
  locale: LocaleCode
  onPress: () => void
}) {
  const styles = useThemedStyles(makeStyles)
  const parts = place.distanceKm !== undefined ? distanceParts(place.distanceKm, locale) : null
  const sep = formatText(locale).separator
  const detail = [parts ? `⁦${parts.value}⁩ ${parts.unit}` : null, closesText(place, locale)]
    .filter(Boolean)
    .join(sep)
  const name = displayName(place)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, detail].filter(Boolean).join(sep)}
      onPress={onPress}
      style={styles.row}
    >
      <Text variant="label" numberOfLines={1} style={styles.rowName}>
        {name}
      </Text>
      {detail ? (
        <Text variant="caption" color="ink2" numberOfLines={1} style={styles.rowDetail}>
          {detail}
        </Text>
      ) : null}
    </Pressable>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    card: {
      gap: space.sm,
      padding: space.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
    },
    kicker: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
    rows: { gap: 2 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: space.md,
      minHeight: 44,
    },
    rowName: { flexShrink: 1 },
    rowDetail: { flexShrink: 0, maxWidth: '55%' },
    all: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44 },
  })
