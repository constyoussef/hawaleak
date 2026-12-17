import { useEffect, useState } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { Ionicons } from '@expo/vector-icons'
import { useAiMotion } from './motion'
import { Surface } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { ai } from '@/i18n/ai'
import {
  radius,
  space,
  springs,
  typeScale,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'

export interface AiComposerProps {
  /** A run is active: the button stops it instead of sending. */
  running: boolean
  /** A send is on its way (no run yet): the button waits, the text stays. */
  busy?: boolean
  onSend: (text: string) => void
  onStop: () => void
}

/** The input pill with one strong action: send, or stop while a run is active. */
export function AiComposer({
  running,
  busy = false,
  onSend,
  onStop,
}: AiComposerProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { handlers, animatedStyle } = useAnimatedPress()
  const { reduced } = useAiMotion()
  const [text, setText] = useState('')
  // Send and stop crossfade on one spring: the arrow turns away and shrinks while the square turns in and grows.
  const morph = useSharedValue(running ? 1 : 0)
  useEffect(() => {
    morph.value = reduced
      ? running
        ? 1
        : 0
      : withSpring(running ? 1 : 0, springs.move)
  }, [running, reduced, morph])
  const arrowStyle = useAnimatedStyle(() => ({
    opacity: 1 - morph.value,
    transform: [
      { rotate: `${morph.value * 90}deg` },
      { scale: 1 - 0.4 * morph.value },
    ],
  }))
  const stopStyle = useAnimatedStyle(() => ({
    opacity: morph.value,
    transform: [
      { rotate: `${(morph.value - 1) * 90}deg` },
      { scale: 0.6 + 0.4 * morph.value },
    ],
  }))
  const canSend = text.trim().length > 0 && !running && !busy

  const submit = () => {
    if (running) return onStop()
    if (!canSend) return
    onSend(text)
    setText('')
  }

  return (
    <Surface variant="raised" radius={radius.pill} style={styles.pill}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={ai.composer.placeholder}
        placeholderTextColor={colors.ink3}
        accessibilityLabel={ai.composer.placeholder}
        multiline
        blurOnSubmit
        returnKeyType="send"
        onSubmitEditing={submit}
        style={styles.input}
      />
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={running ? ai.composer.stop : ai.composer.send}
        accessibilityState={{ disabled: !running && !canSend }}
        disabled={!running && !canSend}
        onPress={submit}
        {...handlers}
        style={[
          styles.action,
          !running && !canSend && styles.actionIdle,
          animatedStyle,
        ]}
      >
        <Animated.View style={[styles.icon, arrowStyle]}>
          <Ionicons
            name="arrow-up"
            size={22}
            color={!running && !canSend ? colors.ink3 : colors.onBrand}
          />
        </Animated.View>
        <Animated.View style={[styles.icon, stopStyle]}>
          <Ionicons name="stop" size={22} color={colors.onBrand} />
        </Animated.View>
      </AnimatedPressable>
    </Surface>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      minHeight: 56,
      paddingStart: space.xl,
      paddingEnd: space.sm,
      paddingVertical: space.xs,
    },
    input: {
      ...typeScale.body,
      flex: 1,
      maxHeight: 120,
      color: t.colors.ink,
      paddingVertical: space.sm,
    },
    action: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brand,
    },
    icon: {
      position: 'absolute',
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionIdle: { backgroundColor: t.colors.surface3 },
  })
