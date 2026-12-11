import { I18nManager, StyleSheet, View } from 'react-native'
import { AppText, IconButton } from '@/components/ui'
import { space } from '@/theme'

export interface ScreenTitleProps {
  title: string
  /** Secondary line under the title (e.g. a count). */
  subtitle?: string
  /** Shows the back button when given. */
  onBack?: () => void
}

/** Screen header for pages that draw their own: optional back button, largeHeading title, ink2 subtitle. */
export function ScreenTitle({ title, subtitle, onBack }: ScreenTitleProps) {
  return (
    <View style={styles.wrap}>
      {onBack ? (
        <IconButton
          // RTL: "back" points to the right edge, so the glyph flips with the layout.
          icon={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
          iconSize={24}
          accessibilityLabel="رجوع"
          onPress={onBack}
        />
      ) : null}
      <View style={styles.texts}>
        <AppText variant="largeHeading" accessibilityRole="header">
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="bodySmall" color="ink2">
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
