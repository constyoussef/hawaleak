import { StyleSheet } from 'react-native'
import type { ComponentType } from 'react'
import { Ionicons } from '@expo/vector-icons'
import type { StyleProp, ViewStyle } from 'react-native'
import type { PublicPlace } from '@hawaleak/types'
import { Text } from '@/components/ui'
import { callPlace, whatsappPlace } from '@/lib/contact'
import { openDirections } from '@/lib/directions'
import { displayName } from '@/lib/format'
import { useWorldsSharedStrings } from '@/i18n/worldsShared'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { Glass } from './Glass'

/** What a world's primary button receives (the best way to reach the place). */
export interface PrimaryActionProps {
  label: string
  icon: keyof typeof Ionicons.glyphMap
  accessibilityLabel: string
  onPress: () => void
  style?: StyleProp<ViewStyle>
}

/** The floating bar: 56 buttons and 8 padding. */
export const ACTION_BAR_HEIGHT = 72

/**
 * The sticky action bar of a place page: the primary is the best way to
 * reach the place (call, else WhatsApp, else directions), with WhatsApp and
 * directions beside it as 56 buttons. The world supplies its own primary
 * button and whether the panel is glass or solid.
 */
export function PlaceActionBar({
  place,
  primary: Primary,
  solid = false,
  bottom,
  margin = space.lg,
}: {
  place: PublicPlace
  primary: ComponentType<PrimaryActionProps>
  solid?: boolean
  /** Distance from the bottom edge of the screen. */
  bottom: number
  margin?: number
}) {
  const styles = useThemedStyles(makeStyles)
  const t = useWorldsSharedStrings()
  const name = displayName(place)
  const whatsappNumber = place.whatsapp || place.phone
  const call = () => callPlace(place.phone!, place.id)
  const whatsapp = () => whatsappPlace(whatsappNumber!, place.id)
  const directions = () => openDirections(place)
  const directionsLabel = t.directionsTo({ name })

  return (
    <Glass
      testID="place-action-bar"
      bar
      solid={solid}
      radius={28}
      style={[styles.bar, { bottom, start: margin, end: margin }]}
    >
      {place.phone ? (
        <>
          <Primary
            label={t.call}
            icon="call"
            accessibilityLabel={t.callPlaceA11y({ name })}
            onPress={call}
            style={styles.flex}
          />
          <BarButton solid={solid} icon="logo-whatsapp" label={t.whatsapp} onPress={whatsapp} />
          <BarButton
            solid={solid}
            icon="navigate-outline"
            label={t.route}
            accessibilityLabel={directionsLabel}
            onPress={directions}
          />
        </>
      ) : whatsappNumber ? (
        <>
          <Primary
            label={t.whatsapp}
            icon="logo-whatsapp"
            accessibilityLabel={t.whatsappPlaceA11y({ name })}
            onPress={whatsapp}
            style={styles.flex}
          />
          <BarButton
            solid={solid}
            icon="navigate-outline"
            label={t.route}
            accessibilityLabel={directionsLabel}
            onPress={directions}
          />
        </>
      ) : (
        <Primary
          label={t.directions}
          icon="navigate"
          accessibilityLabel={directionsLabel}
          onPress={directions}
          style={styles.flex}
        />
      )}
    </Glass>
  )
}

/** A 56-wide button of the action bar: a glyph over a micro label. */
export function BarButton({
  icon,
  label,
  onPress,
  accessibilityLabel,
  solid = false,
}: {
  icon: keyof typeof Ionicons.glyphMap
  label: string
  onPress: () => void
  accessibilityLabel?: string
  solid?: boolean
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <Glass
      strong
      solid={solid}
      radius={radius.lg}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={styles.barButton}
    >
      <Ionicons name={icon} size={22} color={colors.ink} />
      <Text variant="micro" color="ink2" dense numberOfLines={1}>
        {label}
      </Text>
    </Glass>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    flex: { flex: 1 },
    // Floating, no shadow or elevation: the glass panel is translucent.
    bar: {
      position: 'absolute',
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      padding: space.sm,
    },
    barButton: {
      width: 56,
      height: 56,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.hair,
    },
  })
