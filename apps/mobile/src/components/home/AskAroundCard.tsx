import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Chip, Text } from '@/components/ui'
import { useAiEntry } from '@/hooks/useAiAccess'
import { useHomeStrings } from '@/i18n/home'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

/**
 * "Can't find what you need?": a few example questions that open the AI
 * workspace pre-filled. Same gate as every other AI entry (the API flag);
 * renders nothing when the assistant is off.
 */
export function AskAroundCard() {
  const s = useHomeStrings()
  const ai = useAiEntry()
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  if (!ai.visible) return null
  const examples = [s.ask.example1, s.ask.example2, s.ask.example3]
  return (
    <View testID="home-ask-around" style={styles.card}>
      <View style={styles.head}>
        <View style={styles.tile}>
          <Ionicons name="sparkles-outline" size={20} color={colors.brandText} />
        </View>
        <View style={styles.texts}>
          <Text variant="label" accessibilityRole="header">
            {s.ask.title}
          </Text>
          <Text variant="caption" color="ink2">
            {s.ask.subtitle}
          </Text>
        </View>
      </View>
      <View style={styles.chips}>
        {examples.map((q) => (
          <Chip key={q} label={q} onPress={() => ai.open(q)} />
        ))}
      </View>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      gap: space.md,
      padding: space.lg,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
    },
    head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    tile: {
      width: 40,
      height: 40,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brandSoft,
    },
    texts: { flex: 1 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  })
