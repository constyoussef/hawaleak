import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { AppText, CategoryIcon, ListRow, StatusPill } from '@/components/ui'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { displayName, formatDistance, keyAttribute } from '@/lib/format'
import { callPlace } from '@/lib/contact'
import { definitionsFor, placeCategory } from '@/lib/categories'
import { useCategories } from '@/hooks/useCategories'

interface PlaceCardProps {
  place: PublicPlace
  /** Defaults to opening the place profile. */
  onPress?: () => void
  /** Extra trailing control (e.g. remove from saved), after the call button. */
  trailing?: ReactNode
  /**
   * list: category / search / saved rows (48 call button, no icon).
   * compact: home's open-now rows (category icon 40, 44 call button).
   */
  variant?: 'list' | 'compact'
}

/**
 * The one place row, for use inside a `ListSection` (or `GroupedItem`):
 * name, StatusPill, "distance · key attribute" and a call button. Closed
 * places are dimmed so open ones read first.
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
  const compact = variant === 'compact'
  const closed = place.openStatus?.openNow === false
  const distance =
    place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null
  const category = placeCategory(place)
  const attribute = keyAttribute(place, definitionsFor(useCategories(), category.id))
  const meta = [distance, attribute].filter(Boolean).join(' · ')
  const name = displayName(place)

  const subtitle = compact ? (
    <View style={styles.compactSub}>
      <StatusPill status={place.openStatus} />
      {distance ? (
        <AppText variant="caption" color="ink2" numberOfLines={1}>
          {distance}
        </AppText>
      ) : null}
    </View>
  ) : (
    <View style={styles.sub}>
      <StatusPill status={place.openStatus} />
      {meta ? (
        <AppText variant="caption" color="ink2" numberOfLines={1}>
          {meta}
        </AppText>
      ) : null}
    </View>
  )

  const call = place.phone ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`اتصال بـ ${name}`}
      onPress={() => callPlace(place.phone!)}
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
    compactSub: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    trailing: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    call: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.surface2,
    },
    callList: { width: 48, height: 48, borderRadius: radius.pill },
    callCompact: { width: 44, height: 44, borderRadius: radius.pill },
  })
