import { StyleSheet, View } from 'react-native'
import { AppText, IconButton } from '@/components/ui'
import { space } from '@/theme'

export interface ScreenTitleProps {
  title: string
  /** Secondary line under the title (e.g. a count). */
  subtitle?: string
  /** Shows the back button when given. */
  onBack?: () => void
}

/** Screen header for pages that draw their own: optional back button, largeTitle, ink2 subtitle. */
export function ScreenTitle({ title, subtitle, onBack }: ScreenTitleProps) {
  return (
    <View style={styles.wrap}>
      {onBack ? (
        <IconButton
          // RTL: "back" points to the right edge.
          icon="chevron-forward"
          iconSize={24}
          accessibilityLabel="رجوع"
          onPress={onBack}
        />
      ) : null}
      <View style={styles.texts}>
        <AppText variant="largeTitle" accessibilityRole="header">
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="callout" color="ink2">
            {subtitle}
          </AppText>
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.md,
    gap: space.sm,
    alignItems: 'flex-start',
  },
  texts: { alignSelf: 'stretch' },
})
