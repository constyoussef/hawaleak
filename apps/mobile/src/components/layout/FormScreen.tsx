import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native'
import { Banner } from '@/components/ui'
import { space, useThemedStyles, type Theme } from '@/theme'

export interface FormScreenProps {
  children: ReactNode
  /** Pinned under the scroll view (the save button), in the thumb zone. */
  footer: ReactNode
  /** Save failure, shown right above the footer button. */
  error?: string | null
}

/** Edit screen body: scrolling fields, a pinned footer, keyboard-aware on iOS. */
export function FormScreen({ children, footer, error }: FormScreenProps) {
  const styles = useThemedStyles(makeStyles)
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      <View style={styles.footer}>
        {error ? <Banner variant="warning" message={error} /> : null}
        {footer}
      </View>
    </KeyboardAvoidingView>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    content: { padding: space.lg, gap: space.xl, paddingBottom: space.xxxl },
    footer: {
      padding: space.lg,
      gap: space.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.colors.separator,
      backgroundColor: t.colors.surface,
    },
  })
