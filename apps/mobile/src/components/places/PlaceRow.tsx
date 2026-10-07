import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { useTheme, useThemedStyles, type Theme } from '@/theme'
import { displayName, formatDistance, placeTypeLabel } from '@/lib/format'

interface PlaceRowProps {
  place: PublicPlace
  /** Optional trailing action (e.g. remove from saved). */
  trailing?: React.ReactNode
  /** Defaults to opening the place profile. */
  onPress?: () => void
}

/** One place in a vertical list: flat surface (content layer, no glass). */
export function PlaceRow({ place, trailing, onPress }: PlaceRowProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const meta = [
    placeTypeLabel(place.type),
    place.district,
    place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null,
  ]
    .filter(Boolean)
    .join(' • ')

  return (
    <TouchableOpacity style={styles.row} activeOpacity={0.85} onPress={onPress ?? (() => router.push(`/place/${place.id}`))}>
      {place.coverImage ? (
        <Image source={{ uri: place.coverImage }} style={styles.thumb} />
      ) : (
        <View style={[styles.thumb, styles.thumbEmpty]}>
          <Ionicons name="storefront-outline" size={22} color={colors.ink3} />
        </View>
      )}
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {displayName(place)}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {meta}
        </Text>
        <View style={styles.ratingRow}>
          <Ionicons name="star" size={12} color={colors.star} />
          <Text style={styles.rating}>{place.rating.toFixed(1)}</Text>
        </View>
      </View>
      {trailing}
    </TouchableOpacity>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 10,
      borderRadius: 18,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    thumb: {
      width: 64,
      height: 64,
      borderRadius: 14,
      backgroundColor: t.colors.surface2,
    },
    thumbEmpty: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    info: {
      flex: 1,
      alignItems: 'flex-start',
      gap: 3,
    },
    name: {
      color: t.colors.ink,
      fontSize: 16,
      fontWeight: '800',
    },
    meta: {
      color: t.colors.ink2,
      fontSize: 12,
    },
    ratingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    rating: {
      color: t.colors.ink,
      fontSize: 12,
      fontWeight: '700',
    },
  })
