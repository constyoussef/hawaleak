import { I18nManager, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Button, Surface, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { useAiEntryStrings } from '@/i18n/aiEntry'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

export interface AiAskCardProps {
  /** search: shown when a search found little; home: a quiet row under the search box. */
  variant: 'search' | 'home'
  /** What the person searched for; the search variant hands it to the workspace. */
  query?: string
  onPress: () => void
}

/** Dev-only entry into the AI workspace (gated by AI_PREVIEW at the call site). */
export function AiAskCard({ variant, onPress }: AiAskCardProps) {
  const aiEntry = useAiEntryStrings()
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { handlers, animatedStyle } = useAnimatedPress()

  if (variant === 'search') {
    return (
      <Surface variant="card" radius={radius.lg} style={styles.searchCard}>
        <View style={styles.tile}>
          <Ionicons name="sparkles-outline" size={22} color={colors.brandText} />
        </View>
        <Text variant="heading" accessibilityRole="header">
          {aiEntry.search.title}
        </Text>
        <Text variant="body" color="ink2">
          {aiEntry.search.body}
        </Text>
        <Button
          label={aiEntry.search.button}
          variant="secondary"
          onPress={onPress}
          style={styles.searchButton}
        />
      </Surface>
    )
  }

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={aiEntry.home.title}
      accessibilityHint={aiEntry.home.subtitle}
      onPress={onPress}
      {...handlers}
      style={[styles.homeRow, animatedStyle]}
    >
      <View style={styles.tile}>
        <Ionicons name="sparkles-outline" size={22} color={colors.brandText} />
      </View>
      <View style={styles.homeText}>
        <Text variant="label" numberOfLines={1}>
          {aiEntry.home.title}
        </Text>
        <Text variant="caption" color="ink2" numberOfLines={1}>
          {aiEntry.home.subtitle}
        </Text>
      </View>
      <Ionicons
        name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
        size={18}
        color={colors.ink3}
      />
    </AnimatedPressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    searchCard: {
      marginTop: space.lg,
      padding: space.xl,
      gap: space.sm,
      alignItems: 'flex-start',
    },
    searchButton: { marginTop: space.sm },
    tile: {
      width: 44,
      height: 44,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brandSoft,
    },
    homeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 64,
      paddingVertical: space.sm,
      paddingStart: space.md,
      paddingEnd: space.lg,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
    },
    homeText: { flex: 1 },
  })
