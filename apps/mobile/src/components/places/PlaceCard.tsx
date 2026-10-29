import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import {
  FONT,
  radius,
  space,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { displayName, formatDistance, keyAttribute } from '@/lib/format'
import { callPlace } from '@/lib/contact'
import { OpenStatusLine } from './OpenStatusLine'

interface PlaceCardProps {
  place: PublicPlace
  /** Defaults to opening the place profile. */
  onPress?: () => void
  /** Extra trailing control (e.g. remove from saved), after the call button. */
  trailing?: React.ReactNode
}

/**
 * The one list card: name, open status, "distance · key attribute" and a
 * call button. Solid card with the `card` elevation. Closed places are
 * dimmed so open ones read first.
 */
export function PlaceCard({ place, onPress, trailing }: PlaceCardProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const closed = place.openStatus?.openNow === false
  const meta = [
    place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null,
    keyAttribute(place),
  ]
    .filter(Boolean)
    .join(' · ')
  const name = displayName(place)

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={onPress ?? (() => router.push(`/place/${place.id}`))}
      accessibilityRole="button"
      accessibilityLabel={name}
    >
      <View style={[styles.main, closed && styles.dimmed]}>
        {place.coverImage ? (
          <Image source={{ uri: place.coverImage }} style={styles.thumb} />
        ) : (
          <View style={[styles.thumb, styles.thumbEmpty]}>
            <Ionicons name="storefront-outline" size={24} color={colors.ink3} />
          </View>
        )}
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          <OpenStatusLine status={place.openStatus} />
          {meta ? (
            <Text style={styles.meta} numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
        </View>
      </View>
      {place.phone ? (
        <TouchableOpacity
          style={styles.call}
          activeOpacity={0.8}
          onPress={() => callPlace(place.phone!)}
          accessibilityRole="button"
          accessibilityLabel={`اتصال بـ ${name}`}
        >
          <Ionicons name="call" size={22} color={colors.onBrand} />
        </TouchableOpacity>
      ) : null}
      {trailing}
    </TouchableOpacity>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md - 2,
      padding: space.md - 2,
      minHeight: 88,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      ...t.elevation.card,
    },
    main: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
    },
    dimmed: { opacity: 0.65 },
    thumb: {
      width: 64,
      height: 64,
      borderRadius: radius.md,
      backgroundColor: t.colors.surface2,
    },
    thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
    info: { flex: 1, alignItems: 'flex-start', gap: 3 },
    name: {
      color: t.colors.ink,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 16,
    },
    meta: { color: t.colors.ink2, fontSize: 12 },
    call: {
      width: 48,
      height: 48,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brand,
    },
  })
