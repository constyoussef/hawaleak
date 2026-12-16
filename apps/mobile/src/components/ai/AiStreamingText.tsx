import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { Text } from '@/components/ui'
import { space, useThemedStyles, type Theme } from '@/theme'
import { useAiMotion } from './motion'

/** A soft blinking caret at the end of the live text. */
function Caret() {
  const { reduced } = useAiMotion()
  const styles = useThemedStyles(makeStyles)
  const level = useSharedValue(1)
  useEffect(() => {
    if (!reduced) level.value = withRepeat(withSequence(withTiming(0.15, { duration: 500 }), withTiming(1, { duration: 500 })), -1)
  }, [level, reduced])
  const blink = useAnimatedStyle(() => ({ opacity: level.value }))
  return <Animated.View testID="stream-caret" style={[styles.caret, blink]} />
}

export interface AiStreamingTextProps {
  text: string
  streaming: boolean
}

/**
 * The live buffer of a text part: each word fades in as its chunk arrives
 * (the last, still growing word simply extends). Hidden from screen readers
 * while it streams; the final text part is announced once.
 */
export function AiStreamingText({ text, streaming }: AiStreamingTextProps) {
  const { fadeIn } = useAiMotion()
  const styles = useThemedStyles(makeStyles)
  const words = text.split(' ').filter((w) => w.length > 0)
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.flow}
    >
      {words.map((word, i) => (
        <Animated.View key={i} entering={fadeIn}>
          <Text variant="body">{word}</Text>
        </Animated.View>
      ))}
      {streaming ? <Caret /> : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    flow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.xs },
    caret: { width: 2, height: 20, borderRadius: 1, backgroundColor: t.colors.brandText },
  })
