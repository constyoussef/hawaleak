import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AccessibilityInfo, StyleSheet } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { Ionicons } from '@expo/vector-icons'
import { BottomOverlay } from '@/components/layout/BottomOverlay'
import {
  inversePalette,
  radius,
  space,
  typeScale,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { Text } from './Text'

export const TOAST_MS = 2200
const FADE_MS = 180

interface ToastState {
  id: number
  message: string
}

interface ToastApi {
  show: (message: string, options?: { duration?: number }) => void
}

const ToastContext = createContext<ToastApi | null>(null)

/** Show a one-line confirmation ("تم الحفظ"). One at a time; a new one replaces the old. */
export function useToast(): ToastApi {
  const api = useContext(ToastContext)
  if (!api) throw new Error('useToast must be used inside <ToastProvider>')
  return api
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null)
  const idRef = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const show = useCallback<ToastApi['show']>((message, options) => {
    if (timer.current) clearTimeout(timer.current)
    idRef.current += 1
    setToast({ id: idRef.current, message })
    AccessibilityInfo.announceForAccessibility(message)
    timer.current = setTimeout(
      () => setToast(null),
      options?.duration ?? TOAST_MS,
    )
  }, [])

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const api = useMemo(() => ({ show }), [show])
  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast ? (
        <BottomOverlay pointerEvents="none">
          <ToastBar key={toast.id} message={toast.message} />
        </BottomOverlay>
      ) : null}
    </ToastContext.Provider>
  )
}

/** The bar itself: an inverse-surface pill with a green check. Exported for the gallery. */
export function ToastBar({ message }: { message: string }) {
  const { scheme } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  // Inverse surface: ink with canvas text in light; surface3 with ink text in dark.
  const inverse = inversePalette(scheme)
  const dark = scheme === 'dark'
  const textColor = dark ? colors.ink : colors.canvas
  const reduceMotion = useReducedMotion()
  const opacity = useSharedValue(reduceMotion ? 1 : 0)
  useEffect(() => {
    if (!reduceMotion) opacity.value = withTiming(1, { duration: FADE_MS })
  }, [opacity, reduceMotion])
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }))
  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.bar, animated]}
    >
      <Ionicons name="checkmark-circle" size={22} color={dark ? colors.open : inverse.open} />
      <Text variant="label" style={[styles.text, { color: textColor }]}>
        {message}
      </Text>
    </Animated.View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      marginHorizontal: space.lg,
      marginBottom: space.xl,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
      borderRadius: radius.pill,
      backgroundColor: t.scheme === 'dark' ? t.colors.surface3 : t.colors.ink,
      ...t.elevation.overlay,
    },
    text: { ...typeScale.label, flex: 1 },
  })

