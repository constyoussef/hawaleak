import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { MediaStatusBar } from '@/components/layout/MediaStatusBar'
import { GYM, ThemeProvider, useThemedStyles, type Theme } from '@/theme'

/** The gym world's frame: always the dark olive-lime theme, whatever the user picked, with a light status bar. */
export function GymScreen({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={GYM}>
      <Frame>{children}</Frame>
    </ThemeProvider>
  )
}

function Frame({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View testID="gym-screen" style={styles.root}>
      <MediaStatusBar />
      {children}
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({ root: { flex: 1, backgroundColor: t.colors.canvas } })
