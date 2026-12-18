import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { PublicPlace } from '@hawaleak/types'
import { Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { callPlace, whatsappPlace } from '@/lib/contact'
import { openDirections } from '@/lib/directions'
import { displayName } from '@/lib/format'
import { usePlaceStrings } from '@/i18n/place'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { supportedActions, type PlaceActionKey } from './placeActions'

const ICON: Record<PlaceActionKey, keyof typeof Ionicons.glyphMap> = {
  call: 'call',
  whatsapp: 'logo-whatsapp',
  directions: 'navigate-outline',
}

/**
 * The actions right under the title: call (primary, the brand colour),
 * WhatsApp and directions as equal 60 high buttons, a glyph over a label. Only
 * what the place supports is drawn; the first is the primary. Tracking lives
 * in `callPlace`, `whatsappPlace` and `openDirections`.
 */
export function PlaceActionRow({ place }: { place: PublicPlace }) {
  const styles = useThemedStyles(makeStyles)
  const t = usePlaceStrings()
  const name = displayName(place)
  const actions = supportedActions(place)
  if (actions.length === 0) return null
  const whatsappNumber = place.whatsapp || place.phone
  const spec: Record<PlaceActionKey, { label: string; a11y: string; onPress: () => void }> = {
    call: { label: t.call, a11y: t.callPlaceA11y({ name }), onPress: () => callPlace(place.phone!, place.id) },
    whatsapp: {
      label: t.whatsapp,
      a11y: t.whatsappPlaceA11y({ name }),
      onPress: () => whatsappPlace(whatsappNumber!, place.id),
    },
    directions: {
      label: t.directions,
      a11y: t.directionsPlaceA11y({ name }),
      onPress: () => openDirections(place),
    },
  }
  return (
    <View testID="place-action-row" style={styles.row}>
      {actions.map((key, i) => (
        <ActionButton key={key} icon={ICON[key]} primary={i === 0} {...spec[key]} />
      ))}
    </View>
  )
}

function ActionButton({
  icon,
  label,
  a11y,
  onPress,
  primary,
}: {
  icon: keyof typeof Ionicons.glyphMap
  label: string
  a11y: string
  onPress: () => void
  primary: boolean
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      {...handlers}
      style={[styles.button, primary ? styles.primary : styles.secondary, animatedStyle]}
    >
      <Ionicons name={icon} size={22} color={primary ? colors.onBrand : colors.brandText} />
      <Text variant="label" dense numberOfLines={1} color={primary ? 'onBrand' : 'ink'}>
        {label}
      </Text>
    </AnimatedPressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: space.sm },
    button: {
      flex: 1,
      minHeight: 60,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.hair,
      paddingHorizontal: space.sm,
    },
    primary: { backgroundColor: t.colors.brand },
    secondary: {
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
    },
  })
