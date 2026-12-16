import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { Arc, Chip, SectionHeader, Text } from '@/components/ui'
import { ai } from '@/i18n/ai'
import { space } from '@/theme'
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
  // The arc breathes slowly (still under Reduce Motion).
  const breath = useSharedValue(1)
  useEffect(() => {
    if (!reduced)
      breath.value = withRepeat(
        withSequence(withTiming(1.12, { duration: 1800 }), withTiming(1, { duration: 1800 })),
        -1,
      )
  }, [breath, reduced])
  const breathing = useAnimatedStyle(() => ({ transform: [{ scale: breath.value }] }))
  return (
    <Animated.View entering={fadeIn} style={styles.box}>
      <Animated.View testID="ai-orb" style={breathing}>
        <Arc size={56} dot={12} />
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
            <Chip label={text} onPress={() => onSuggest(text)} />
          </Animated.View>
        ))}
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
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
