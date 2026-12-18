import type { ReactNode } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { NativeStackHeaderProps } from 'expo-router'
import { useLocale } from '@hawaleak/i18n'
import { AppText, IconButton } from '@/components/ui'
import { useNavigationStrings } from '@/i18n/navigation'
import { space, useThemedStyles, type Theme } from '@/theme'

export interface HeaderBarProps {
  /** Shows the back (or close) button at the start edge when given. */
  onBack?: () => void
  backIcon?: 'back' | 'close'
  /** Overrides the default «رجوع» / close label. */
  backLabel?: string
  title?: string
  /** Small line centred under the title. */
  subtitle?: string
  /** Buttons at the end edge. The start side is given the same width, so the title stays centred. */
  trailing?: ReactNode
  testID?: string
}

/**
 * The one header row used everywhere: back (or close) at the start edge, the
 * title centred on the screen, trailing buttons (or nothing) at the end edge.
 * Both sides share the free width equally (flex 1, min 44), so the title is
 * centred whatever the trailing side holds.
 */
export function HeaderBar({
  onBack,
  backIcon = 'back',
  backLabel,
  title,
  subtitle,
  trailing,
  testID = 'header-bar',
}: HeaderBarProps) {
  const styles = useThemedStyles(makeStyles)
  const { isRTL } = useLocale()
  const s = useNavigationStrings()
  const close = backIcon === 'close'
  return (
    <View testID={testID} style={styles.row}>
      <View testID={`${testID}-start`} style={[styles.side, styles.start]}>
        {onBack ? (
          <IconButton
            // RTL: "back" points to the right edge, so the glyph flips with the layout.
            icon={close ? 'close' : isRTL ? 'chevron-forward' : 'chevron-back'}
            iconSize={24}
            accessibilityLabel={backLabel ?? (close ? s.close : s.back)}
            onPress={onBack}
          />
        ) : null}
      </View>
      {title ? (
        <View style={styles.middle}>
          <AppText
            testID={`${testID}-title`}
            variant="sectionHeading"
            accessibilityRole="header"
            numberOfLines={1}
            style={styles.title}
          >
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="bodySmall" color="ink2" numberOfLines={1} style={styles.title}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
      ) : null}
      <View testID={`${testID}-end`} style={[styles.side, styles.end]}>
        {trailing}
      </View>
    </View>
  )
}

/**
 * Stack header drawn in JS so it looks the same on iOS and Android: one row
 * with a solid back (or close, for modals) button at the start edge and the
 * title centred, over the canvas (no bar fill of its own).
 * Never the system back button, which shows the previous route's name.
 */
export function AppHeader({ navigation, options, back }: NativeStackHeaderProps) {
  const styles = useThemedStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const modal = options.presentation === 'modal'
  // An iOS modal is a sheet below the status bar; everything else starts under it.
  const top = modal && Platform.OS === 'ios' ? space.md : insets.top + space.xs

  const title = typeof options.title === 'string' ? options.title : ''
  // canGoBack also covers the first screen of a nested stack (staff).
  const canBack = Boolean(back) || modal || navigation.canGoBack()

  return (
    <View testID="app-header" style={[styles.bar, { paddingTop: top }]}>
      <HeaderBar
        testID="app-header-row"
        onBack={canBack ? navigation.goBack : undefined}
        backIcon={modal ? 'close' : 'back'}
        title={title}
      />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    bar: {
      paddingBottom: space.sm,
      backgroundColor: t.colors.canvas,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 44,
      gap: space.sm,
      paddingHorizontal: space.lg,
      paddingVertical: space.xs,
    },
    side: { flex: 1, minWidth: 44, flexDirection: 'row', alignItems: 'center' },
    start: { justifyContent: 'flex-start' },
    end: { justifyContent: 'flex-end', gap: space.xs },
    middle: { flexShrink: 1, alignItems: 'center' },
    title: { textAlign: 'center' },
  })
