import { StyleSheet, View } from 'react-native'
import { Arc, Chip, Text } from '@/components/ui'
import { ai } from '@/i18n/ai'
import { space } from '@/theme'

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
  return (
    <View style={styles.box}>
      <Arc size={56} dot={12} />
      <Text variant="heading" style={styles.center}>
        {ai.empty.greeting}
      </Text>
      <Text variant="body" color="ink2" style={styles.center}>
        {ai.empty.firstUse}
      </Text>
      <Text variant="label" color="ink3" style={styles.suggestTitle}>
        {ai.empty.suggestionsTitle}
      </Text>
      <View style={styles.chips}>
        {SUGGESTIONS.map((text) => (
          <Chip key={text} label={text} onPress={() => onSuggest(text)} />
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.xxxl,
  },
  center: { textAlign: 'center' },
  suggestTitle: { marginTop: space.lg },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.sm,
  },
})
