import { useMemo, useRef, useState } from 'react'
import { Animated, PanResponder, View, type LayoutChangeEvent } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLocale } from '@hawaleak/i18n'
import { useReduceMotion, useTheme } from '@/theme'
import { AppText } from './AppText'

const THUMB = 58
const PAD = 6
/** How far (of the travel) the thumb must go to confirm. */
const THRESHOLD = 0.85

interface SlideToConfirmProps {
  label: string
  onConfirm: () => void
  disabled?: boolean
}

/**
 * Slide the thumb from the start edge to the end edge to confirm a step that
 * cannot be undone. Screen readers get an "activate" action, and the screen
 * shows a plain button beside it for anyone who cannot swipe.
 */
export function SlideToConfirm({ label, onConfirm, disabled }: SlideToConfirmProps) {
  const { colors } = useTheme()
  const { isRTL, dirSign } = useLocale()
  const reduce = useReduceMotion()
  const [travel, setTravel] = useState(0)
  const x = useRef(new Animated.Value(0)).current
  const travelRef = useRef(0)
  const confirmRef = useRef(onConfirm)
  confirmRef.current = onConfirm
  const disabledRef = useRef(!!disabled)
  disabledRef.current = !!disabled
  // Under RTL the start edge is on the right, so the thumb travels left (negative x).
  const dir = dirSign

  const settle = (to: number, done?: () => void) => {
    if (reduce) {
      x.setValue(to)
      done?.()
      return
    }
    Animated.timing(x, { toValue: to, duration: 160, useNativeDriver: true }).start(() => done?.())
  }

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !disabledRef.current,
        onMoveShouldSetPanResponder: () => !disabledRef.current,
        onPanResponderMove: (_, g) => {
          const t = travelRef.current
          x.setValue(Math.max(0, Math.min(t, g.dx * dir)) * dir)
        },
        onPanResponderRelease: (_, g) => {
          const t = travelRef.current
          if (t > 0 && g.dx * dir >= t * THRESHOLD) settle(t * dir, () => confirmRef.current())
          else settle(0)
        },
        onPanResponderTerminate: () => settle(0),
      }),
    [dir, reduce],
  )

  const onLayout = (e: LayoutChangeEvent) => {
    const t = Math.max(0, e.nativeEvent.layout.width - THUMB - PAD * 2 - 4)
    travelRef.current = t
    setTravel(t)
  }

  const labelOpacity = x.interpolate({
    inputRange: travel > 0 ? [Math.min(0, travel * dir), Math.max(0, travel * dir)] : [0, 1],
    outputRange: dir === 1 ? [1, 0.2] : [0.2, 1],
    extrapolate: 'clamp',
  })

  return (
    <View
      onLayout={onLayout}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityActions={[{ name: 'activate', label }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'activate' && !disabled) onConfirm()
      }}
      style={{
        minHeight: 72,
        borderRadius: 36,
        borderWidth: 2,
        borderColor: disabled ? colors.separator : colors.brandEdge,
        backgroundColor: disabled ? colors.surface2 : colors.brandSoft,
        shadowColor: colors.brand,
        shadowOpacity: disabled ? 0 : 0.5,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 0 },
        justifyContent: 'center',
        alignItems: 'flex-start',
        paddingHorizontal: PAD,
      }}
    >
      <Animated.View
        style={{ position: 'absolute', start: 0, end: 0, alignItems: 'center', justifyContent: 'center', opacity: labelOpacity }}
        pointerEvents="none"
      >
        <AppText variant="button" tone="brand" center style={{ paddingStart: THUMB + PAD * 2, paddingEnd: PAD * 2 }}>
          {label}
        </AppText>
      </Animated.View>
      <Animated.View
        {...pan.panHandlers}
        style={{
          width: THUMB,
          height: THUMB,
          borderRadius: THUMB / 2,
          backgroundColor: disabled ? colors.surface3 : colors.brand,
          borderWidth: 2,
          borderColor: disabled ? colors.separator : colors.brandEdge,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: colors.brand,
          shadowOpacity: 0.8,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 0 },
          transform: [{ translateX: x }],
        }}
      >
        <Ionicons
          name={isRTL ? 'chevron-back' : 'chevron-forward'}
          size={30}
          color={colors.onBrand}
        />
      </Animated.View>
    </View>
  )
}
