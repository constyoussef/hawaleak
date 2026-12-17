import { memo } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { Numeral, StatusPill, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { useCategories } from '@/hooks/useCategories'
import { definitionsFor, placeCategory } from '@/lib/categories'
import { displayName, distanceParts, formatDistance, keyAttribute, statusHeadline } from '@/lib/format'
import { useWorldsSharedStrings } from '@/i18n/worldsShared'
import { space, useThemedStyles, type Theme } from '@/theme'
import { CallButton } from './CallButton'
import type { Tint } from './tint'

export interface PlaceRowProps {
  place: PublicPlace
  tint: Tint
  /** A glyph or mark before the name. */
  leading?: ReactNode
  /** Where the row goes; defaults to the place page. */
  href?: string
  /** A third line (a service line, a price band). */
  extra?: string | null
  /** An extra control after the call button (remove from saved). */
  trailing?: ReactNode
}

/**
 * A text-first place row for the worlds that list by facts: name and
 * distance on one line, the status and the one key attribute under it, and a
 * round call button in the world's tint. Closed places read grey through their status. The call button
 * is a sibling of the pressable body, not a child (a nested pressable would
 * hide it from screen readers).
 */
export const PlaceRow = memo(function PlaceRow({ place, tint, leading, href, extra, trailing }: PlaceRowProps) {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const t = useWorldsSharedStrings()
  const { handlers, animatedStyle } = useAnimatedPress()
  const defs = definitionsFor(useCategories(), placeCategory(place).id)
  const name = displayName(place)
  const distance = place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null
  const parts = place.distanceKm !== undefined ? distanceParts(place.distanceKm) : null
  const attribute = extra === undefined ? keyAttribute(place, defs) : extra
  const { headline, caption } = statusHeadline(place.openStatus)
  return (
    <View style={styles.row}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={[name, headline, caption].filter(Boolean).join(t.commaSeparator)}
        onPress={() => router.push(href ?? `/place/${place.id}`)}
        {...handlers}
        style={[styles.body, animatedStyle]}
      >
        {leading}
        <View style={styles.texts}>
          <View style={styles.titleLine}>
            <Text variant="headline" numberOfLines={2} style={styles.title}>
              {name}
            </Text>
            {parts ? <Numeral value={parts.value} unit={parts.unit} /> : null}
          </View>
          <StatusPill status={place.openStatus} />
          {attribute ? (
            <Text variant="caption" color="ink2" numberOfLines={1}>
              {attribute}
            </Text>
          ) : null}
        </View>
      </AnimatedPressable>
      {place.phone ? (
        <CallButton phone={place.phone} placeId={place.id} name={name} tint={tint} />
      ) : null}
      {trailing}
    </View>
  )
})

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 76,
      paddingVertical: space.md,
      paddingHorizontal: space.lg,
    },
    body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
    texts: { flex: 1, gap: space.xs },
    titleLine: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
    title: { flex: 1 },
  })
