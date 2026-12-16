import { useEffect, useRef } from 'react'
import { Animated, I18nManager, View } from 'react-native'
import { blendHex, space, useReduceMotion, useTheme } from '@/theme'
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
        transform: [{ rotate: I18nManager.isRTL ? '45deg' : '-45deg' }],
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.canvas }} />
    </View>
  )
}

/** The stretch between two stops: teal to lime, lime when walked, dashes when dim. */
function Segment({ mode, walked, opacity }: { mode: RouteMode; walked: boolean; opacity: Animated.Value }) {
  const { colors } = useTheme()
  return (
    <Animated.View
      style={{ width: 5, flex: 1, minHeight: 28, borderRadius: 3, overflow: 'hidden', opacity }}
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
export function RouteLine({ stops, mode = 'solid' }: { stops: RouteStop[]; mode?: RouteMode }) {
  const breath = useBreath(mode === 'breathing')
  return (
    <View>
      {stops.map((stop, i) => {
        const last = i === stops.length - 1
        return (
          <View key={`${stop.kind}-${i}`} style={{ flexDirection: 'row', gap: space.lg, opacity: stop.dim ? 0.6 : 1 }}>
            <View style={{ width: 28, alignItems: 'center' }}>
              <Marker kind={stop.kind} done={stop.done} />
              {last ? null : <Segment mode={mode} walked={!!stop.done} opacity={breath} />}
            </View>
            <View style={{ flex: 1, gap: space.xs, paddingBottom: last ? 0 : space.xl }}>
              <AppText variant="label" tone={stop.kind === 'pickup' ? 'pickup' : 'brand'}>
                {stop.caption}
              </AppText>
              <AppText variant="stop">{stop.title}</AppText>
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

/** A short horizontal route, used as the picture on the home screen (no data on it). */
export function RouteHero({ mode }: { mode: RouteMode }) {
  const { colors } = useTheme()
  const breath = useBreath(mode === 'breathing')
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, opacity: breath, paddingVertical: space.xl }}
    >
      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: mode === 'dashed' ? colors.ink3 : colors.routeStart }} />
      <View style={{ flex: 1, height: 5, flexDirection: 'row', borderRadius: 3, overflow: 'hidden' }}>
        {Array.from({ length: 24 }, (_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              backgroundColor:
                mode === 'dashed'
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
          width: 28,
          height: 28,
          borderRadius: 14,
          borderBottomStartRadius: 0,
          backgroundColor: mode === 'dashed' ? colors.ink3 : colors.routeEnd,
          transform: [{ rotate: I18nManager.isRTL ? '45deg' : '-45deg' }],
        }}
      />
    </Animated.View>
  )
}
