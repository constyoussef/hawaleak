import { StyleSheet, View } from 'react-native'
import * as Updates from 'expo-updates'
import { madaPalettes } from '@hawaleak/tokens'
import { Arc, Text } from '@/components/ui'
import { useUpdateStrings } from '@/i18n/update'
import { space } from '@/theme'
import type { StartupUpdatePhase } from '@/lib/startupUpdate'

// Always the dark palette, like the native splash. The dark canvas is the
// closest token to the splash colour, so the hand-off is near-seamless.
const DARK = madaPalettes.dark
const SPLASH_BG = DARK.canvas
const LIGHT = DARK.ink
const TRACK = DARK.surface3
const FILL = DARK.brandText

/** Whole percent, 0-100, from expo-updates' 0-1 progress. */
export const percentOf = (progress?: number) =>
  Math.max(0, Math.min(100, Math.round((progress ?? 0) * 100)))

/**
 * Full-screen cold-start update screen: logo, progress bar and text, always
 * dark and light-on-dark like the splash. Percent uses Western digits.
 */
export function StartupUpdateScreen({ phase }: { phase: StartupUpdatePhase }) {
  const { downloadProgress } = Updates.useUpdates()
  const s = useUpdateStrings()
  const applying = phase === 'applying'
  const percent = applying ? 100 : percentOf(downloadProgress)
  const label = applying
    ? s.startup.applying
    : s.startup.downloading({ percent })
  return (
    <View style={styles.root}>
      <View
        style={styles.logo}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text variant="wordmark" style={styles.word}>
          {s.brandName}
        </Text>
        <Arc size={22} thickness={2.5} rotate={-20} dot={8} tint={FILL} />
      </View>
      <View
        style={styles.track}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: 100, now: percent }}
      >
        {/* A row child fills from the start edge, which is the right edge in RTL. */}
        <View style={[styles.fill, { width: `${percent}%` }]} />
      </View>
      <Text variant="body" style={styles.text} accessibilityLiveRegion="polite">
        {label}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: SPLASH_BG,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xxl,
    gap: space.lg,
  },
  logo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: space.xl,
  },
  word: { color: LIGHT },
  track: {
    width: '70%',
    height: 6,
    borderRadius: 3,
    backgroundColor: TRACK,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  fill: { height: '100%', borderRadius: 3, backgroundColor: FILL },
  text: { color: LIGHT, textAlign: 'center' },
})
