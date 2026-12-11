import { StyleSheet, View } from 'react-native'
import { Text, type TextColor } from '@/components/ui'
import { radius, space, useTheme } from '@/theme'

export type PillTone = 'wait' | 'action' | 'good' | 'bad' | 'muted'

type SoftFill = 'closingSoonSoft' | 'infoSoft' | 'openSoft' | 'dangerSoft' | 'surface2'

/** Soft status pill per tone: action = closingSoon, wait = info, good = open, bad = danger, muted = surface2 / ink2. */
const PILL: Record<PillTone, { fg: TextColor; bg: SoftFill }> = {
  action: { fg: 'closingSoon', bg: 'closingSoonSoft' },
  wait: { fg: 'info', bg: 'infoSoft' },
  good: { fg: 'open', bg: 'openSoft' },
  bad: { fg: 'danger', bg: 'dangerSoft' },
  muted: { fg: 'ink2', bg: 'surface2' },
}

export function ClaimPill({ tone, label }: { tone: PillTone; label: string }) {
  const { colors } = useTheme()
  const { fg, bg } = PILL[tone]
  return (
    <View
      testID={`claim-pill-${tone}`}
      accessibilityLabel={label}
      style={[styles.pill, { backgroundColor: colors[bg] }]}
    >
      <View style={[styles.dot, { backgroundColor: colors[fg] }]} />
      <Text variant="label" color={fg}>
        {label}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm - 2,
    minHeight: 28,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
})
