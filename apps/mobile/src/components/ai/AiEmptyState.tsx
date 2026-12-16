import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { SectionHeader, Text } from '@/components/ui'
import { AiChip } from './AiChip'
import { ai } from '@/i18n/ai'
import { LOGO_GRADIENT, radius, space, useTheme } from '@/theme'
import { linear } from '@/theme/gradients'
import { useAiMotion } from './motion'

const SUGGESTIONS = [
  ai.suggestion.paper,
  ai.suggestion.medicine,
  ai.suggestion.laptop,
  ai.suggestion.place,
]

export interface AiEmptyStateProps {
  /** A tapped suggestion is sent as the user's message. */
  onSuggest: (text: string) => void
}

/** First use: a greeting and a few things to ask. Suggestions are sample prompts that run the scripted flows. */
export function AiEmptyState({ onSuggest }: AiEmptyStateProps) {
  const { reduced, rise, fadeIn } = useAiMotion()
  const { colors } = useTheme()
  // The arc breathes slowly (still under Reduce Motion).
  const breath = useSharedValue(1)
  useEffect(() => {
    if (!reduced)
      breath.value = withRepeat(
        withSequence(withTiming(1.1, { duration: 2000, easing: Easing.inOut(Easing.quad) }),
          withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.quad) })),
        -1,
      )
  }, [breath, reduced])
  const breathing = useAnimatedStyle(() => ({ transform: [{ scale: breath.value }] }))
  return (
    <Animated.View entering={fadeIn} style={styles.box}>
      {/* The logo motif from the home slogan: a gradient arch over the warm dot. */}
      <Animated.View testID="ai-orb" style={[styles.motif, breathing]}>
        <View style={styles.archClip}>
          <View style={styles.archDisc} />
          <View style={[styles.archCore, { backgroundColor: colors.canvas }]} />
        </View>
        <View style={[styles.dot, { backgroundColor: colors.warm }]} />
      </Animated.View>
      <Text variant="largeHeading" style={styles.start}>
        {ai.empty.greeting}
      </Text>
      <Text variant="body" color="ink2" style={styles.start}>
        {ai.empty.firstUse}
      </Text>
      <View style={styles.suggestTitle}>
        <SectionHeader title={ai.empty.suggestionsTitle} />
      </View>
      <View style={styles.chips}>
        {SUGGESTIONS.map((text, i) => (
          <Animated.View key={text} entering={rise(i + 3)}>
            <AiChip label={text} onPress={() => onSuggest(text)} />
          </Animated.View>
        ))}
      </View>
    </Animated.View>
  )
}

const ARCH = 64
const STROKE = 6
const DOT = 12

const styles = StyleSheet.create({
  // The logo gradient on the arch: the screen's one gradient while it is empty (the radar takes over once a search runs).
  motif: { width: ARCH, height: ARCH / 2 + space.sm + DOT },
  archClip: { width: ARCH, height: ARCH / 2, overflow: 'hidden' },
  archDisc: {
    width: ARCH,
    height: ARCH,
    borderRadius: ARCH / 2,
    experimental_backgroundImage: linear(
      'to right',
      LOGO_GRADIENT.map((c, i): [string, string] => [c, `${(i / (LOGO_GRADIENT.length - 1)) * 100}%`]),
    ),
  },
  archCore: {
    position: 'absolute',
    top: STROKE,
    start: STROKE,
    width: ARCH - STROKE * 2,
    height: ARCH - STROKE * 2,
    borderRadius: radius.pill,
  },
  dot: {
    position: 'absolute',
    top: ARCH / 2 + space.sm,
    start: (ARCH - DOT) / 2,
    width: DOT,
    height: DOT,
    borderRadius: radius.pill,
  },
  box: {
    alignItems: 'flex-start',
    gap: space.md,
    paddingHorizontal: space.sm,
    paddingVertical: space.xxxl,
  },
  start: { alignSelf: 'stretch' },
  suggestTitle: { marginTop: space.lg, alignSelf: 'stretch' },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
})
