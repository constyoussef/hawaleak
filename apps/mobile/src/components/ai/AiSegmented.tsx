import { useEffect, useRef, useState } from 'react'
import { I18nManager, Pressable, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { Ionicons } from '@expo/vector-icons'
import { Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { radius, space, springs, useTheme, useThemedStyles, type Theme } from '@/theme'
import { useAiMotion } from './motion'

export interface AiSegment<T extends string> {
  value: T
  label: string
  icon?: keyof typeof Ionicons.glyphMap
}

export interface AiSegmentedProps<T extends string> {
  options: readonly AiSegment<T>[]
  value: T
  onChange: (value: T) => void
}

const PAD = 4

/** The app's segmented control with a thumb that slides to the chosen segment on a spring (instead of jumping). */
export function AiSegmented<T extends string>({ options, value, onChange }: AiSegmentedProps<T>) {
  const { colors } = useTheme()
  const { reduced } = useAiMotion()
  const styles = useThemedStyles(makeStyles)
  const [width, setWidth] = useState(0)
  const segment = width > 0 ? (width - PAD * 2) / options.length : 0
  const index = Math.max(0, options.findIndex((o) => o.value === value))
  const x = useSharedValue(0)
  // The thumb starts at the logical start edge; RTL flips the direction of travel.
  const target = index * segment * (I18nManager.isRTL ? -1 : 1)
  const placed = useRef(false)
  useEffect(() => {
    if (segment === 0) return
    x.value = placed.current && !reduced ? withSpring(target, springs.move) : target
    placed.current = true
  }, [target, segment, reduced, x])
  const thumb = useAnimatedStyle(() => ({ width: segment, transform: [{ translateX: x.value }] }))
  return (
    <View
      accessibilityRole="radiogroup"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={styles.track}
    >
      <Animated.View style={[styles.thumb, thumb]} />
      {options.map((o) => {
        const selected = o.value === value
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) {
                haptics.selection()
                onChange(o.value)
              }
            }}
            style={styles.segment}
          >
            {o.icon ? <Ionicons name={o.icon} size={16} color={selected ? colors.ink : colors.ink2} /> : null}
            <Text variant="label" dense color={selected ? 'ink' : 'ink2'}>
              {o.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    track: {
      flexDirection: 'row',
      padding: PAD,
      minHeight: 44,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface2,
    },
    thumb: {
      position: 'absolute',
      top: PAD,
      bottom: PAD,
      start: PAD,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface,
      ...t.elevation.card,
    },
    segment: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.xs + 2,
      minHeight: 36,
    },
  })
