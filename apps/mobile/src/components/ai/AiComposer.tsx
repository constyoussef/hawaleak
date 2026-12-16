import { useState } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Surface } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { ai } from '@/i18n/ai'
import {
  radius,
  space,
  typeScale,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'

export interface AiComposerProps {
  /** A run is active: the button stops it instead of sending. */
  running: boolean
  onSend: (text: string) => void
  onStop: () => void
}

/** The input pill with one strong action: send, or stop while a run is active. */
export function AiComposer({ running, onSend, onStop }: AiComposerProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { handlers, animatedStyle } = useAnimatedPress()
  const [text, setText] = useState('')
  const canSend = text.trim().length > 0 && !running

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
        <Ionicons
          name={running ? 'stop' : 'arrow-up'}
          size={22}
          color={!running && !canSend ? colors.ink3 : colors.onBrand}
        />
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
    actionIdle: { backgroundColor: t.colors.surface3 },
  })
