import { useEffect, useRef } from 'react'
import { Animated, View } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import { blendHex, radius, space, useReduceMotion, useTheme } from '@/theme'
import { Glow } from './Backdrop'
import { AppText } from './AppText'

/** solid: finished or still; dashed: dim and not live (off duty, no network); breathing: online, waiting. */
export type RouteMode = 'solid' | 'dashed' | 'breathing'

const SLICES = 16

/** Fades between 1 and 0.45 over 3.2 s; static under Reduce Motion or when not breathing. */
function useBreath(active: boolean): Animated.Value {
  const reduce = useReduceMotion()
  const value = useRef(new Animated.Value(1)).current
  useEffect(() => {
    if (!active || reduce) {
      value.setValue(1)
      return
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: 0.45, duration: 1600, useNativeDriver: true }),
        Animated.timing(value, { toValue: 1, duration: 1600, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [active, reduce, value])
  return value
}

/** The pickup dot (teal) or the drop-off pin (lime/green). */
function Marker({ kind, done }: { kind: 'pickup' | 'dropoff'; done?: boolean }) {
  const { colors } = useTheme()
  const { isRTL } = useLocale()
  const fill = done ? colors.ink3 : kind === 'pickup' ? colors.routeStart : colors.routeEnd
  if (kind === 'pickup') {
    return (
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          backgroundColor: fill,
          borderWidth: 4,
          borderColor: colors.canvas,
        }}
      />
    )
  }
  return (
    <View
      style={{
        width: 24,
        height: 24,
        borderRadius: 12,
        borderBottomStartRadius: 0,
        backgroundColor: fill,
        transform: [{ rotate: isRTL ? '45deg' : '-45deg' }],
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.canvas }} />
    </View>
  )
}

/** The stretch between two stops: teal to lime, lime when walked, dashes when dim. */
function Segment({ mode, walked, opacity, tall }: { mode: RouteMode; walked: boolean; opacity: Animated.Value; tall?: boolean }) {
  const { colors } = useTheme()
  return (
    <Animated.View
      style={{ width: 5, flex: 1, minHeight: tall ? 120 : 56, borderRadius: 3, overflow: 'hidden', opacity }}
    >
      {Array.from({ length: SLICES }, (_, i) => {
        const gap = mode === 'dashed' && i % 2 === 1
        return (
          <View
            key={i}
            style={{
              flex: 1,
              backgroundColor: gap
                ? 'transparent'
                : mode === 'dashed'
                  ? colors.ink3
                  : walked
                    ? colors.brand
                    : blendHex(colors.routeStart, colors.routeEnd, i / (SLICES - 1)),
            }}
          />
        )
      })}
    </Animated.View>
  )
}

export interface RouteStop {
  kind: 'pickup' | 'dropoff'
  /** Small coloured label above the title, e.g. "الاستلام من". */
  caption: string
  title: string
  lines?: string[]
  done?: boolean
  dim?: boolean
  /** Extra content under the text (call and map buttons). */
  children?: React.ReactNode
}

/** The route line: structure of the run screen, in place of stacked cards. */
export function RouteLine({ stops, mode = 'solid', large }: { stops: RouteStop[]; mode?: RouteMode; large?: boolean }) {
  const breath = useBreath(mode === 'breathing')
  return (
    <View>
      {stops.map((stop, i) => {
        const last = i === stops.length - 1
        return (
          <View key={`${stop.kind}-${i}`} style={{ flexDirection: 'row', gap: space.lg, opacity: stop.dim ? 0.6 : 1 }}>
            <View style={{ width: 28, alignItems: 'center' }}>
              <Marker kind={stop.kind} done={stop.done} />
              {last ? null : <Segment mode={mode} walked={!!stop.done} opacity={breath} tall={large} />}
            </View>
            <View style={{ flex: 1, gap: space.xs, paddingBottom: last ? 0 : space.xxxl }}>
              <AppText variant="label" tone={stop.kind === 'pickup' ? 'pickup' : 'brand'}>
                {stop.caption}
              </AppText>
              <AppText variant={large ? 'largeHeading' : 'stop'}>{stop.title}</AppText>
              {stop.lines?.map((line) => (
                <AppText key={line} variant="body" tone="ink2">
                  {line}
                </AppText>
              ))}
              {stop.children}
            </View>
          </View>
        )
      })}
    </View>
  )
}

/**
 * The home picture: a tall route from a glowing "you" dot to the lime pin.
 * Online it breathes and sends out rings; off duty it is dashed and dim.
 * It carries no data.
 */
export function RouteHero({ mode }: { mode: RouteMode }) {
  const { colors, scheme } = useTheme()
  const { isRTL } = useLocale()
  const live = mode !== 'dashed'
  const breath = useBreath(mode === 'breathing')
  const night = scheme === 'dark'
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        flex: 1,
        minHeight: 260,
        borderRadius: radius.xl,
        borderWidth: 1,
        borderColor: colors.hairline,
        backgroundColor: colors.surface,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Animated.View style={{ position: 'absolute', top: -60, opacity: live ? breath : 0.4 }}>
        <Glow color={colors.routeStart} size={320} strength={live ? (night ? 2 : 1) : 0.4} />
      </Animated.View>
      <Animated.View style={{ position: 'absolute', bottom: -70, opacity: live ? breath : 0.4 }}>
        <Glow color={colors.routeEnd} size={300} strength={live ? (night ? 2 : 1) : 0.3} />
      </Animated.View>
      <View style={{ flex: 1, alignItems: 'center', paddingVertical: space.xxl }}>
        <View style={{ alignItems: 'center', justifyContent: 'center', width: 120, height: 120 }}>
          {live
            ? [120, 80].map((d) => (
                <Animated.View
                  key={d}
                  style={{
                    position: 'absolute',
                    width: d,
                    height: d,
                    borderRadius: d / 2,
                    borderWidth: 2,
                    borderColor: colors.routeStart,
                    opacity: Animated.multiply(breath, 0.4),
                  }}
                />
              ))
            : null}
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: live ? colors.routeStart : colors.ink3,
              borderWidth: 6,
              borderColor: colors.surface,
              shadowColor: colors.routeStart,
              shadowOpacity: live ? 0.9 : 0,
              shadowRadius: 18,
              shadowOffset: { width: 0, height: 0 },
            }}
          />
        </View>
        <View style={{ width: 6, flex: 1, minHeight: 40, borderRadius: 3, overflow: 'hidden', marginVertical: -16 }}>
          {Array.from({ length: 24 }, (_, i) => (
            <View
              key={i}
              style={{
                flex: 1,
                backgroundColor: !live
                  ? i % 2 === 0
                    ? colors.ink3
                    : 'transparent'
                  : blendHex(colors.routeStart, colors.routeEnd, i / 23),
              }}
            />
          ))}
        </View>
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            borderBottomStartRadius: 0,
            backgroundColor: live ? colors.routeEnd : colors.ink3,
            transform: [{ rotate: isRTL ? '45deg' : '-45deg' }],
            alignItems: 'center',
            justifyContent: 'center',
            shadowColor: colors.routeEnd,
            shadowOpacity: live ? 0.9 : 0,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 0 },
          }}
        >
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.surface }} />
        </View>
      </View>
    </View>
  )
}
