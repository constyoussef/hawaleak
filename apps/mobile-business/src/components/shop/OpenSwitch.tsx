import { Animated, I18nManager, Pressable } from 'react-native'
import { radius, useTheme } from '@/theme'
import { useLight } from './useLight'

const W = 88
const H = 52
const PAD = 5
const THUMB = H - PAD * 2

/**
 * The big open/closed switch (target 88 x 52). Cyan track with a navy thumb
 * when open, grey and hollow-looking when closed. Tapping asks for how long;
 * it never flips on its own.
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
  // The thumb sits at the start side when open (cyan side), like the mockup, and mirrors in RTL.
  const travel = light.interpolate({ inputRange: [0, 1], outputRange: [(I18nManager.isRTL ? -1 : 1) * (W - THUMB - PAD * 2), 0] })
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
          backgroundColor: open ? colors.live : colors.surface3,
          borderWidth: open ? 0 : 1,
          borderColor: colors.separator,
          justifyContent: 'center',
        }}
      >
        <Animated.View
          style={{
            width: THUMB,
            height: THUMB,
            borderRadius: radius.pill,
            backgroundColor: open ? colors.sign : colors.ink3,
            transform: [{ translateX: travel }],
          }}
        />
      </Animated.View>
    </Pressable>
  )
}
