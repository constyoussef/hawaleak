import { useEffect, useState, type ReactNode } from 'react'
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useUiStrings } from '@/i18n/ui'
import { MEDIA, radius, space, useThemedStyles, type Theme } from '@/theme'
import { IconButton } from './IconButton'
import { Text } from './Text'

export interface SheetProps {
  visible: boolean
  onClose: () => void
  title?: string
  children?: ReactNode
  closeLabel?: string
}

const EXIT_MS = 200

/**
 * Bottom sheet (surface, xl top radius, overlay elevation, grabber): backdrop fades, sheet springs up. Closes from the backdrop,
 * the close button or the Android back button (no drag: gesture-handler is not
 * a dependency). Skips motion when Reduce Motion is on.
 */
export function Sheet({
  visible,
  onClose,
  title,
  children,
  closeLabel,
}: SheetProps) {
  const styles = useThemedStyles(makeStyles)
  const ui = useUiStrings()
  const resolvedClose = closeLabel ?? ui.close
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const reduceMotion = useReducedMotion()
  const [mounted, setMounted] = useState(visible)
  const progress = useSharedValue(0)

  useEffect(() => {
    if (visible) {
      setMounted(true)
      progress.value = reduceMotion
        ? 1
        : withSpring(1, { damping: 24, stiffness: 300, overshootClamping: false })
      return
    }
    progress.value = reduceMotion ? 0 : withTiming(0, { duration: EXIT_MS })
    const timer = setTimeout(() => setMounted(false), reduceMotion ? 0 : EXIT_MS)
    return () => clearTimeout(timer)
  }, [visible, reduceMotion, progress])

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, progress.value)),
  }))
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * height }],
  }))

  return (
    <Modal
      transparent
      statusBarTranslucent
      animationType="none"
      visible={mounted}
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable
            testID="sheet-backdrop"
            accessibilityRole="button"
            accessibilityLabel={resolvedClose}
            onPress={onClose}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }, sheetStyle]}
        >
          <View style={styles.grabber} />
          {title ? (
            <View style={styles.header}>
              <Text variant="sectionHeading" accessibilityRole="header" style={styles.title}>
                {title}
              </Text>
              <IconButton
                icon="close"
                accessibilityLabel={resolvedClose}
                onPress={onClose}
                size={36}
                iconSize={18}
              />
            </View>
          ) : null}
          {children}
        </Animated.View>
      </View>
    </Modal>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    root: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { backgroundColor: MEDIA.dim },
    sheet: {
      backgroundColor: t.colors.surface,
      borderTopStartRadius: radius.xl,
      borderTopEndRadius: radius.xl,
      // Shadows barely read on dark ink: a hairline carries the edge (spec section 4).
      borderTopWidth: t.scheme === 'dark' ? 1 : 0,
      borderColor: t.colors.separator,
      paddingHorizontal: space.lg,
      gap: space.md,
      ...t.elevation.overlay,
    },
    grabber: {
      alignSelf: 'center',
      width: 36,
      height: 5,
      borderRadius: 3,
      marginTop: space.sm,
      backgroundColor: t.colors.surface3,
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    title: { flex: 1 },
  })
