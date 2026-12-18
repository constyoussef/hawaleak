import { useCallback } from 'react'
import { Linking, Pressable, StyleSheet, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Text } from '@/components/ui'
import { useMapStrings } from '@/i18n/map'
import { useUserLocation } from '@/hooks/useUserLocation'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

let asked = false

/** Test seam: forget that the Map already asked this app run. */
export function resetMapLocationAsk() {
  asked = false
}

/**
 * Opening the Map is a clear context for location: ask once per app run
 * when the permission is still undetermined. Never asks again after that.
 */
export function useAskLocationOnMapFocus() {
  const { resolved, status, request } = useUserLocation()
  useFocusEffect(
    useCallback(() => {
      if (asked || !resolved || status !== 'undetermined') return
      asked = true
      void request()
    }, [resolved, status, request]),
  )
}

/**
 * Small pill over the map while location is off: "Turn on" asks again,
 * "Settings" once the system will not ask any more.
 */
export function MapLocationPill() {
  const { resolved, status, canAskAgain, request } = useUserLocation()
  const { colors } = useTheme()
  const s = useMapStrings()
  const styles = useThemedStyles(makeStyles)
  if (!resolved || status === 'granted') return null
  const label = canAskAgain ? s.locationTurnOn : s.locationSettings
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <Pressable
        testID="map-location-pill"
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={canAskAgain ? () => void request() : () => void Linking.openSettings()}
        style={styles.pill}
      >
        <Ionicons name="location-outline" size={18} color={colors.brandText} />
        <Text variant="label" color="brandText">
          {label}
        </Text>
      </Pressable>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    wrap: { alignItems: 'flex-start', paddingHorizontal: space.lg },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs,
      minHeight: 44,
      paddingHorizontal: space.md,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      ...t.elevation.raised,
    },
  })
