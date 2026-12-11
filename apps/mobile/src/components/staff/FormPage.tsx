import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Banner, Text } from '@/components/ui'
import { space, useThemedStyles, type Theme } from '@/theme'

export interface FormPageProps {
  children: ReactNode
  /** The sticky action bar: the one primary button of the screen. */
  footer: ReactNode
  /** Failure shown right above the footer button, as a warning Banner. */
  error?: string | null
  /** Page heading (largeHeading, header role) drawn above the fields. */
  title?: string
  /** Small ink2 line above the heading. */
  kicker?: string
}

/**
 * Body of an owner or staff form: scrolling fields over the canvas and a
 * sticky raised action bar in the thumb zone, keyboard-aware on iOS.
 */
export function FormPage({ children, footer, error, title, kicker }: FormPageProps) {
  const styles = useThemedStyles(makeStyles)
  const insets = useSafeAreaInsets()
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {title ? (
          <View style={styles.titleBlock}>
            {kicker ? (
              <Text variant="label" color="ink2">
                {kicker}
              </Text>
            ) : null}
            <Text variant="largeHeading" accessibilityRole="header">
              {title}
            </Text>
          </View>
        ) : null}
        {children}
      </ScrollView>
      <View
        style={[styles.bar, { paddingBottom: space.lg + Math.min(insets.bottom, space.xl) }]}
      >
        {error ? <Banner variant="warning" message={error} /> : null}
        {footer}
      </View>
    </KeyboardAvoidingView>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    content: { padding: space.xl, gap: space.xl, paddingBottom: space.xxxl },
    titleBlock: { gap: 2 },
    bar: {
      paddingHorizontal: space.xl,
      paddingTop: space.lg,
      gap: space.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.colors.separator,
      backgroundColor: t.colors.surface,
      ...t.elevation.raised,
    },
  })
