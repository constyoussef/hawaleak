import { useMemo } from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { PlaceType } from '@hawaleak/types'
import {
  FONT,
  radius,
  space,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { displayName, isNightInCairo } from '@/lib/format'
import { callPlace } from '@/lib/contact'
import { OpenStatusLine } from './OpenStatusLine'

/**
 * Home's one contextual card: at night (22:00-06:00 Cairo) the first open
 * pharmacy, with a call button. Renders nothing otherwise, or when none is open.
 */
export function NightPharmacyCard() {
  const night = isNightInCairo()
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { data } = useBrowse(
    { type: PlaceType.PHARMACY, openNow: true, pageSize: 1 },
    { enabled: night },
  )
  const place = useMemo(() => flattenBrowse(data).items[0], [data])

  if (!night || !place) return null

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.title}>
          <Ionicons name="moon" size={18} color={colors.accent} />
          <Text style={styles.titleText}>صيدليات فاتحة دلوقتي</Text>
        </View>
        <TouchableOpacity
          onPress={() => router.push('/category/PHARMACY?openNow=1')}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="link"
        >
          <Text style={styles.link}>عرض الكل</Text>
        </TouchableOpacity>
      </View>
      <TouchableOpacity
        style={styles.row}
        activeOpacity={0.85}
        onPress={() => router.push(`/place/${place.id}`)}
        accessibilityRole="button"
      >
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>
            {displayName(place)}
          </Text>
          <OpenStatusLine status={place.openStatus} />
        </View>
        {place.phone ? (
          <TouchableOpacity
            style={styles.call}
            activeOpacity={0.8}
            onPress={() => callPlace(place.phone!)}
            accessibilityRole="button"
            accessibilityLabel={`اتصال بـ ${displayName(place)}`}
          >
            <Ionicons name="call" size={22} color={colors.onBrand} />
          </TouchableOpacity>
        ) : null}
      </TouchableOpacity>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      padding: space.lg,
      gap: space.md - 2,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      ...t.elevation.card,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    title: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 },
    titleText: {
      color: t.colors.ink,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 15,
    },
    link: {
      color: t.colors.accent,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 13,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md - 2,
      minHeight: 48,
    },
    info: { flex: 1, alignItems: 'flex-start', gap: 3 },
    name: {
      color: t.colors.ink,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 16,
    },
    call: {
      width: 48,
      height: 48,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brand,
    },
  })
