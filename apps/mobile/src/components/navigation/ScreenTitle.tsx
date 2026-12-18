import { StyleSheet, View } from 'react-native'
import { AppText } from '@/components/ui'
import { HeaderBar } from './AppHeader'
import { space } from '@/theme'

export interface ScreenTitleProps {
  title: string
  /** Secondary line under the title (e.g. a count). */
  subtitle?: string
  /** Shows the back button when given. */
  onBack?: () => void
}

/** Screen header for pages that draw their own: the centred HeaderBar with a back button, or a large start-aligned title on tab roots. */
export function ScreenTitle({ title, subtitle, onBack }: ScreenTitleProps) {
  // With a back button: the shared centred header row. Tab roots keep the large start-aligned title.
  if (onBack) {
    return (
      <View style={styles.bar}>
        <HeaderBar onBack={onBack} title={title} subtitle={subtitle} />
      </View>
    )
  }
  return (
    <View style={styles.wrap}>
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
  bar: { paddingTop: space.sm, paddingBottom: space.sm },
  wrap: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.md,
    gap: space.sm,
    alignItems: 'flex-start',
  },
  texts: { alignSelf: 'stretch' },
})
