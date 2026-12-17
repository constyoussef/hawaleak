import { Platform, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { NativeStackHeaderProps } from 'expo-router'
import { useLocale } from '@hawaleak/i18n'
import { AppText, IconButton } from '@/components/ui'
import { useNavigationStrings } from '@/i18n/navigation'
import { space, useThemedStyles, type Theme } from '@/theme'

/**
 * Stack header drawn in JS so it looks the same on iOS and Android: a solid
 * back (or close, for modals) button at the start edge, the title centred,
 * over the canvas (no bar fill of its own).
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

  return (
    <View style={[styles.bar, { paddingTop: top }]}>
      <View style={styles.side}>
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
      <AppText
        variant="sectionHeading"
        accessibilityRole="header"
        numberOfLines={1}
        style={styles.title}
      >
        {typeof options.title === 'string' ? options.title : ''}
      </AppText>
      <View style={styles.side} />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: space.lg,
      paddingBottom: space.sm,
      backgroundColor: t.colors.canvas,
    },
    side: { width: 44 },
    title: { flex: 1, textAlign: 'center' },
  })
