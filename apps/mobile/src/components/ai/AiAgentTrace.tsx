import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { Ionicons } from '@expo/vector-icons'
import { Chip, Text } from '@/components/ui'
import { ai, aiKey } from '@/i18n/ai'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'
import type { AgentPhase, TraceStep } from '@/lib/ai/types'
import { useAiMotion, useTick } from './motion'

const PHASE_ICON: Record<AgentPhase, keyof typeof Ionicons.glyphMap> = {
  understanding: 'bulb-outline',
  retrieving_context: 'locate-outline',
  planning: 'map-outline',
  executing_tools: 'search-outline',
  evaluating: 'funnel-outline',
  responding: 'sparkles-outline',
}

const SIZE = 24

/** The running state: a ring turning once a second (still under Reduce Motion). */
function SpinnerRing() {
  const { reduced } = useAiMotion()
  const styles = useThemedStyles(makeStyles)
  const turn = useSharedValue(0)
  useEffect(() => {
    if (!reduced) turn.value = withRepeat(withTiming(360, { duration: 900, easing: Easing.linear }), -1, false)
  }, [reduced, turn])
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }))
  return <Animated.View testID="trace-spinner" style={[styles.ring, spin]} />
}

/** The finished state: a check that pops in. */
function DoneCheck() {
  const { reduced } = useAiMotion()
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const scale = useSharedValue(reduced ? 1 : 0.4)
  useEffect(() => {
    if (!reduced) scale.value = withSpring(1)
  }, [reduced, scale])
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }))
  return (
    <Animated.View testID="trace-check" style={[styles.badge, styles.done, pop]}>
      <Ionicons name="checkmark" size={16} color={colors.open} />
    </Animated.View>
  )
}

const asNumber = (v: string | number | undefined) => (typeof v === 'number' ? v : undefined)

/** The step's sentence; "checked" and "matching" count up. */
function Sentence({ step }: { step: TraceStep }) {
  const { reduced } = useAiMotion()
  const checked = useTick(asNumber(step.params.checked), reduced)
  const matching = useTick(asNumber(step.params.matching), reduced)
  const params = {
    ...step.params,
    ...(checked !== undefined ? { checked } : {}),
    ...(matching !== undefined ? { matching } : {}),
  }
  return (
    <Text
      variant="bodySmall"
      color={step.state === 'running' ? 'ink' : step.state === 'failed' ? 'ink3' : 'ink2'}
      style={stylesStatic.sentence}
    >
      {aiKey(step.labelKey, params)}
    </Text>
  )
}

function Row({ step, last }: { step: TraceStep; last: boolean }) {
  const { rise, layout } = useAiMotion()
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const icon = PHASE_ICON[step.phase ?? 'executing_tools']
  return (
    <Animated.View
      entering={rise(0)}
      layout={layout}
      testID={`trace-row-${step.state}`}
      accessibilityLabel={aiKey(step.labelKey, step.params)}
      style={styles.row}
    >
      <View style={styles.rail}>
        <View style={styles.badge}>
          {step.state === 'running' ? (
            <>
              <SpinnerRing />
              <Ionicons name={icon} size={12} color={colors.ink2} />
            </>
          ) : step.state === 'done' ? (
            <DoneCheck />
          ) : (
            <View style={[styles.badge, styles.failed]}>
              <Ionicons name="close" size={14} color={colors.ink3} />
            </View>
          )}
        </View>
        {last ? null : <View style={styles.line} />}
      </View>
      <Sentence step={step} />
    </Animated.View>
  )
}

export interface AiAgentTraceProps {
  steps: ReadonlyArray<TraceStep>
  /** The run is live: the timeline grows. When it ends the trace folds into one chip. */
  running: boolean
  durationMs: number | null
}

/** The agent's work as a timeline that grows one row at a time, then folds into "see how I found these". */
export function AiAgentTrace({ steps, running, durationMs }: AiAgentTraceProps) {
  const { layout, fadeIn } = useAiMotion()
  const styles = useThemedStyles(makeStyles)
  const [open, setOpen] = useState(running)
  useEffect(() => setOpen(running), [running])
  if (steps.length === 0) return null
  const seconds = ((durationMs ?? 0) / 1000).toFixed(1)
  return (
    <Animated.View layout={layout} style={styles.box}>
      {running ? null : (
        <Animated.View entering={fadeIn} style={styles.chip}>
          <Chip
            label={ai.trace.chip({ steps: steps.length, seconds })}
            icon={open ? 'chevron-up' : 'git-branch-outline'}
            selected={open}
            onPress={() => setOpen((v) => !v)}
          />
        </Animated.View>
      )}
      {open ? (
        <Animated.View layout={layout} style={styles.timeline}>
          {steps.map((step, i) => (
            <Row key={step.id} step={step} last={i === steps.length - 1} />
          ))}
        </Animated.View>
      ) : null}
    </Animated.View>
  )
}

const stylesStatic = StyleSheet.create({ sentence: { flex: 1, paddingBottom: space.md } })

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    box: { gap: space.sm },
    chip: { alignSelf: 'flex-start' },
    timeline: { paddingTop: space.xs },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
    rail: { alignItems: 'center', alignSelf: 'stretch' },
    badge: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: 'center', justifyContent: 'center' },
    ring: {
      position: 'absolute',
      width: SIZE,
      height: SIZE,
      borderRadius: SIZE / 2,
      borderWidth: 2,
      borderColor: t.colors.separator,
      borderTopColor: t.colors.brandText,
    },
    done: { backgroundColor: t.colors.openSoft },
    failed: { backgroundColor: t.colors.surface2 },
    line: { flex: 1, width: 2, marginVertical: 2, backgroundColor: t.colors.separator, borderRadius: 1 },
  })
