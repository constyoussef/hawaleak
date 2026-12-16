import { Animated, I18nManager, Pressable } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, useTheme } from '@/theme'
import { useLight } from './useLight'

const W = 112
const H = 64
const PAD = 6
const THUMB = H - PAD * 2

/**
 * The big open/closed switch (112 x 64). Open: a cyan track that glows, with a
 * navy thumb carrying a power mark. Closed: a dark track with a grey thumb.
 * Tapping asks for how long; it never flips on its own.
 */
export function OpenSwitch({
  open,
  label,
  disabled,
  onPress,
}: {
  open: boolean
  label: string
  disabled?: boolean
  onPress: () => void
}) {
  const { colors } = useTheme()
  const light = useLight(open)
  // The thumb sits at the start side when open, and mirrors in RTL.
  const travel = light.interpolate({
    inputRange: [0, 1],
    outputRange: [(I18nManager.isRTL ? -1 : 1) * (W - THUMB - PAD * 2), 0],
  })
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: open, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <Animated.View
        style={{
          width: W,
          height: H,
          borderRadius: radius.pill,
          padding: PAD,
          backgroundColor: open ? colors.live : colors.surface2,
          borderWidth: 1,
          borderColor: open ? colors.live : colors.panelBorder,
          justifyContent: 'center',
          shadowColor: colors.live,
          shadowOpacity: open ? 0.8 : 0,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: 0 },
          elevation: open ? 8 : 0,
        }}
      >
        <Animated.View
          style={{
            width: THUMB,
            height: THUMB,
            borderRadius: radius.pill,
            backgroundColor: open ? colors.sign : colors.surface3,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: colors.panelBorder,
            transform: [{ translateX: travel }],
          }}
        >
          <Ionicons name="power" size={22} color={open ? colors.live : colors.ink3} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  )
}
