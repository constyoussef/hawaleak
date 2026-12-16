import { memo, useEffect, useState } from 'react'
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
import { Text } from '@/components/ui'
import { ai, aiKey } from '@/i18n/ai'
import {
  ACCENT,
  space,
  springs,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import type { AgentPhase, TraceStep } from '@/lib/ai/types'
import { AiChip } from './AiChip'
import { Counter } from './Counter'
import { useAiMotion } from './motion'

const PHASE_ICON: Record<AgentPhase, keyof typeof Ionicons.glyphMap> = {
  understanding: 'bulb-outline',
  retrieving_context: 'locate-outline',
  planning: 'map-outline',
  executing_tools: 'search-outline',
  evaluating: 'funnel-outline',
  responding: 'sparkles-outline',
}

const SIZE = 24
const MARK = '\u0001'
const COUNTED = ['checked', 'matching'] as const

/** The running state: a logo-pink ring turning once a second (still under Reduce Motion). */
function SpinnerRing() {
  const { reduced } = useAiMotion()
  const styles = useThemedStyles(makeStyles)
  const turn = useSharedValue(0)
  useEffect(() => {
    if (!reduced)
      turn.value = withRepeat(
        withTiming(360, { duration: 900, easing: Easing.linear }),
        -1,
        false,
      )
  }, [reduced, turn])
  const spin = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value}deg` }],
  }))
  return <Animated.View testID="trace-spinner" style={[styles.ring, spin]} />
}

/** The finished state: a success-green check that springs in. */
function DoneCheck() {
  const { reduced } = useAiMotion()
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const scale = useSharedValue(reduced ? 1 : 0.5)
  useEffect(() => {
    if (!reduced) scale.value = withSpring(1, springs.press)
  }, [reduced, scale])
  const pop = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: scale.value,
  }))
  return (
    <Animated.View
      testID="trace-check"
      style={[styles.badge, styles.done, pop]}
    >
      <Ionicons name="checkmark" size={16} color={colors.open} />
    </Animated.View>
  )
}

/** The step's sentence. "checked" and "matching" are counters that tick on the UI thread. */
function Sentence({ step }: { step: TraceStep }) {
  const counted = COUNTED.filter((k) => typeof step.params[k] === 'number')
  const color =
    step.state === 'running' ? 'ink' : step.state === 'failed' ? 'ink3' : 'ink2'
  if (counted.length === 0) {
    return (
      <Text variant="bodySmall" color={color} style={stylesStatic.sentence}>
        {aiKey(step.labelKey, step.params)}
      </Text>
    )
  }
  const marked = {
    ...step.params,
    ...Object.fromEntries(counted.map((k) => [k, `${MARK}${k}${MARK}`])),
  }
  const pieces = aiKey(step.labelKey, marked).split(MARK)
  return (
    <View style={stylesStatic.counted}>
      {pieces.map((piece, i) =>
        i % 2 === 1 ? (
          <Counter key={i} value={Number(step.params[piece])} color={color} />
        ) : piece.length > 0 ? (
          <Text key={i} variant="bodySmall" color={color}>
            {piece}
          </Text>
        ) : null,
      )}
    </View>
  )
}

const Row = memo(function Row({
  step,
  last,
}: {
  step: TraceStep
  last: boolean
}) {
  const { rise } = useAiMotion()
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const icon = PHASE_ICON[step.phase ?? 'executing_tools']
  return (
    <Animated.View
      entering={rise(0)}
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
})

export interface AiAgentTraceProps {
  steps: ReadonlyArray<TraceStep>
  /** The run is live: the timeline grows. When it ends the same container folds into one chip. */
  running: boolean
  durationMs: number | null
}

/**
 * The agent's work as a timeline that grows one row at a time. When the run
 * ends the container folds on one spring (height and opacity) down to a
 * "see how I found these" chip; the chip unfolds it again. The rows stay
 * mounted, so nothing pops.
 */
export const AiAgentTrace = memo(function AiAgentTrace({
  steps,
  running,
  durationMs,
}: AiAgentTraceProps) {
  const { layout, fadeIn, fadeOut, reduced } = useAiMotion()
  const styles = useThemedStyles(makeStyles)
  const [open, setOpen] = useState(running)
  const progress = useSharedValue(running ? 1 : 0)
  const contentHeight = useSharedValue(0)
  useEffect(() => setOpen(running), [running])
  useEffect(() => {
    progress.value = reduced
      ? open
        ? 1
        : 0
      : withSpring(open ? 1 : 0, springs.move)
  }, [open, reduced, progress])
  // While running the timeline is its natural height; once folded or unfolding it is clipped by the spring.
  const clip = useAnimatedStyle(() =>
    running
      ? { opacity: 1 }
      : {
          height: contentHeight.value * progress.value,
          opacity: progress.value,
        },
  )
  if (steps.length === 0) return null
  const seconds = ((durationMs ?? 0) / 1000).toFixed(1)
  const shown = running || open
  return (
    <Animated.View layout={layout} style={styles.box}>
      {running ? null : (
        <Animated.View entering={fadeIn} exiting={fadeOut} style={styles.chip}>
          <AiChip
            dot
            label={ai.trace.chip({ steps: steps.length, seconds })}
            selected={open}
            onPress={() => setOpen((v) => !v)}
          />
        </Animated.View>
      )}
      <Animated.View
        testID="trace-rows"
        accessibilityElementsHidden={!shown}
        importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
        pointerEvents={shown ? 'auto' : 'none'}
        style={[styles.clip, clip]}
      >
        <View
          onLayout={(e) => (contentHeight.value = e.nativeEvent.layout.height)}
          style={styles.timeline}
        >
          {steps.map((step, i) => (
            <Row key={step.id} step={step} last={i === steps.length - 1} />
          ))}
        </View>
      </Animated.View>
    </Animated.View>
  )
})

const stylesStatic = StyleSheet.create({
  sentence: { flex: 1, paddingBottom: space.md },
  counted: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    paddingBottom: space.md,
  },
})

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    box: { gap: space.sm },
    chip: { alignSelf: 'flex-start' },
    clip: { overflow: 'hidden' },
    timeline: { paddingTop: space.xs },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
    rail: { alignItems: 'center', alignSelf: 'stretch' },
    badge: {
      width: SIZE,
      height: SIZE,
      borderRadius: SIZE / 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ring: {
      position: 'absolute',
      width: SIZE,
      height: SIZE,
      borderRadius: SIZE / 2,
      borderWidth: 2,
      borderColor: t.colors.separator,
      borderTopColor: ACCENT.pink,
    },
    done: { backgroundColor: t.colors.openSoft },
    failed: { backgroundColor: t.colors.surface2 },
    line: {
      flex: 1,
      width: 2,
      marginVertical: 2,
      backgroundColor: t.colors.separator,
      borderRadius: 1,
    },
  })
