import { Platform, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { NativeStackHeaderProps } from 'expo-router'
import { useLocale } from '@hawaleak/i18n'
import { AppText, IconButton } from '@/components/ui'
import { useNavigationStrings } from '@/i18n/navigation'
import { space, useThemedStyles, type Theme } from '@/theme'

/**
 * Stack header drawn in JS so it looks the same on iOS and Android: a solid
 * back (or close, for modals) button on its own row at the start edge, the
 * title below it (start-aligned), over the canvas (no bar fill of its own).
 * Never the system back button, which shows the previous route's name.
 */
export function AppHeader({ navigation, options, back }: NativeStackHeaderProps) {
  const styles = useThemedStyles(makeStyles)
  const { isRTL } = useLocale()
  const s = useNavigationStrings()
  const insets = useSafeAreaInsets()
  const modal = options.presentation === 'modal'
  // An iOS modal is a sheet below the status bar; everything else starts under it.
  const top = modal && Platform.OS === 'ios' ? space.md : insets.top + space.xs

  const title = typeof options.title === 'string' ? options.title : ''

  return (
    <View testID="app-header" style={[styles.bar, { paddingTop: top }]}>
      <View testID="app-header-buttons" style={styles.buttons}>
        {/* canGoBack also covers the first screen of a nested stack (staff). */}
        {back || modal || navigation.canGoBack() ? (
          <IconButton
            // RTL: "back" points to the right edge, so the glyph flips with the layout.
            icon={modal ? 'close' : isRTL ? 'chevron-forward' : 'chevron-back'}
            accessibilityLabel={modal ? s.close : s.back}
            onPress={navigation.goBack}
          />
        ) : null}
      </View>
      {title ? (
        <AppText
          testID="app-header-title"
          variant="largeHeading"
          accessibilityRole="header"
          numberOfLines={2}
          style={styles.title}
        >
          {title}
        </AppText>
      ) : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    bar: {
      paddingHorizontal: space.lg,
      paddingBottom: space.sm,
      gap: space.xs,
      backgroundColor: t.colors.canvas,
    },
    // Own row at the start edge; the title sits below it.
    buttons: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
    title: { alignSelf: 'stretch' },
  })
