import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { callPlace } from '@/lib/contact'
import { useWorldsSharedStrings } from '@/i18n/worldsShared'
import { radius, space } from '@/theme'
import type { Tint } from './tint'

export interface CallButtonProps {
  phone: string
  placeId: string
  /** The place's name, for the screen reader ("Call ..."). */
  name: string
  tint: Tint
  /** `wide` is a labelled pill (56 high); `icon` is a 44 round button for a row. */
  variant?: 'wide' | 'icon'
  label?: string
  style?: StyleProp<ViewStyle>
}

/**
 * The call action of a world in its own colour: a solid fill of the world's
 * tint with the matching text colour. Counts the CALL once the dialer opens.
 */
export function CallButton({
  phone,
  placeId,
  name,
  tint,
  variant = 'icon',
  label,
  style,
}: CallButtonProps) {
  const { handlers, animatedStyle } = useAnimatedPress()
  const t = useWorldsSharedStrings()
  const resolvedLabel = label ?? t.call
  const wide = variant === 'wide'
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={
        wide && label && label !== t.call
          ? t.customCallA11y({ label, name })
          : t.callPlaceA11y({ name })
      }
      onPress={() => callPlace(phone, placeId)}
      {...handlers}
      style={[
        styles.base,
        wide ? styles.wide : styles.round,
        { backgroundColor: tint.solid },
        animatedStyle,
        style,
      ]}
    >
      <View style={styles.content}>
        <Ionicons name="call" size={wide ? 22 : 20} color={tint.onSolid} />
        {wide ? (
          <Text variant="label" dense numberOfLines={1} style={{ color: tint.onSolid }}>
            {resolvedLabel}
          </Text>
        ) : null}
      </View>
    </AnimatedPressable>
  )
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  wide: { minHeight: 56, paddingHorizontal: space.xl },
  round: { width: 44, height: 44 },
  content: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
})
