import { memo, useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { Text } from '@/components/ui'
import { ACCENT, space, useThemedStyles, type Theme } from '@/theme'
import { useAiMotion } from './motion'

/** A pink caret that fades in and out smoothly while the text streams, and fades away when it ends. */
function Caret() {
  const { reduced, fadeIn, fadeOut } = useAiMotion()
  const styles = useThemedStyles(makeStyles)
  const level = useSharedValue(1)
  useEffect(() => {
    if (!reduced)
      level.value = withRepeat(
        withSequence(
          withTiming(0.2, { duration: 520, easing: Easing.inOut(Easing.quad) }),
          withTiming(1, { duration: 520, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
      )
  }, [level, reduced])
  const blink = useAnimatedStyle(() => ({ opacity: level.value }))
  return (
    <Animated.View entering={fadeIn} exiting={fadeOut}>
      <Animated.View testID="stream-caret" style={[styles.caret, blink]} />
    </Animated.View>
  )
}

export interface AiStreamingTextProps {
  text: string
  streaming: boolean
}

/**
 * A text part as words in a wrapping row: each word fades in (150 ms) as its
 * chunk arrives, and the same element stays when the final text replaces the
 * buffer, so the finished block is identical to what was streaming. Screen
 * readers skip it while it streams; the settled text is read once.
 */
export const AiStreamingText = memo(function AiStreamingText({
  text,
  streaming,
}: AiStreamingTextProps) {
  const { fadeIn } = useAiMotion()
  const styles = useThemedStyles(makeStyles)
  const words = text.split(' ').filter((w) => w.length > 0)
  return (
    <View
      accessible={!streaming}
      accessibilityLabel={streaming ? undefined : text}
      accessibilityElementsHidden={streaming}
      importantForAccessibility={streaming ? 'no-hide-descendants' : 'yes'}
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
})

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    flow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: space.xs,
    },
    caret: {
      width: 2,
      height: 20,
      borderRadius: 1,
      backgroundColor: ACCENT.pink,
    },
  })
