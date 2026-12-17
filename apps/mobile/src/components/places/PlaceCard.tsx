import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { AppText, CategoryIcon, ListRow, Numeral, StatusPill } from '@/components/ui'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { displayName, distanceParts, formatDistance, keyAttribute } from '@/lib/format'
import { callPlace } from '@/lib/contact'
import { definitionsFor, placeCategory } from '@/lib/categories'
import { useCategories } from '@/hooks/useCategories'
import { usePlaceStrings } from '@/i18n/place'

interface PlaceCardProps {
  place: PublicPlace
  /** Defaults to opening the place profile. */
  onPress?: () => void
  /** Extra trailing control (e.g. remove from saved), after the call button. */
  trailing?: ReactNode
  /**
   * list: category / search / saved rows (adds a key-attribute line, no icon).
   * compact: home's open-now rows (category icon disc 40).
   */
  variant?: 'list' | 'compact'
}

/**
 * The one place row, for use inside a `ListSection` (or `GroupedItem`):
 * name with the distance Numeral at the end of that line, StatusPill (list
 * rows add the key attribute), and a 44 call button. Closed places are dimmed so open
 * ones read first.
 */
export function PlaceCard({
  place,
  onPress,
  trailing,
  variant = 'list',
}: PlaceCardProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const t = usePlaceStrings()
  const compact = variant === 'compact'
  const closed = place.openStatus?.openNow === false
  const distance =
    place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null
  const category = placeCategory(place)
  const attribute = keyAttribute(place, definitionsFor(useCategories(), category.id))
  const name = displayName(place)
  const dist = place.distanceKm !== undefined ? distanceParts(place.distanceKm) : null

  const subtitle = (
    <View style={styles.sub}>
      <StatusPill status={place.openStatus} />
      {!compact && attribute ? (
        <AppText variant="caption" color="ink2" numberOfLines={1}>
          {attribute}
        </AppText>
      ) : null}
    </View>
  )

  const call = place.phone ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.callPlaceA11y({ name })}
      onPress={() => callPlace(place.phone!, place.id)}
      style={[styles.call, compact ? styles.callCompact : styles.callList]}
    >
      <Ionicons name="call" size={compact ? 20 : 22} color={colors.ink} />
    </Pressable>
  ) : null

  return (
    <ListRow
      title={name}
      subtitle={subtitle}
      leading={
        compact ? (
          <CategoryIcon
            icon={category.icon}
            colorKey={category.colorKey}
            size={40}
          />
        ) : undefined
      }
      tall={!compact}
      dimmed={closed}
      accessibilityLabel={name}
      onPress={onPress ?? (() => router.push(`/place/${place.id}`))}
      titleEnd={
        dist ? (
          <Numeral value={dist.value} unit={dist.unit} />
        ) : undefined
      }
      trailing={
        call || trailing ? (
          <View style={styles.trailing}>
            {call}
            {trailing}
          </View>
        ) : undefined
      }
    />
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    sub: { gap: space.xs, alignItems: 'flex-start' },
    trailing: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    call: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.surface2,
    },
    callList: { width: 44, height: 44, borderRadius: radius.pill },
    callCompact: { width: 44, height: 44, borderRadius: radius.pill },
  })
