import {
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native'
import { BlurView, type BlurTint } from 'expo-blur'
import { GlassView } from 'expo-glass-effect'
import { LinearGradient } from 'expo-linear-gradient'
import { DARK, rgba, useTheme, type GlassLevel, type Theme } from '@/theme'
import { resolveGlassMode } from './glassMode'

export interface GlassProps extends ViewProps {
  /** thin: chips, inputs, small floating buttons · regular: bars, headers
   *  · thick: panels with paragraphs (overlays, sheets). */
  level?: GlassLevel
  /** Pressable glass: native press response on iOS 26. */
  interactive?: boolean
  radius?: number
  /** Force a scheme regardless of the app theme — media chrome over video stays dark. */
  forceScheme?: 'dark'
  style?: StyleProp<ViewStyle>
}

const BLUR_INTENSITY: Record<GlassLevel, number> = {
  thin: 40,
  regular: 60,
  thick: 80,
}
const BLUR_TINT: Record<'light' | 'dark', Record<GlassLevel, BlurTint>> = {
  light: {
    thin: 'systemThinMaterialLight',
    regular: 'systemMaterialLight',
    thick: 'systemThickMaterialLight',
  },
  dark: {
    thin: 'systemThinMaterialDark',
    regular: 'systemMaterialDark',
    thick: 'systemThickMaterialDark',
  },
}

/**
 * A Liquid Glass surface. Never nest one Glass inside another — use a flat
 * `surface2` panel inside glass instead. Children render above the effect.
 */
export function Glass({
  level = 'regular',
  interactive = false,
  radius = 20,
  forceScheme,
  style,
  children,
  ...rest
}: GlassProps) {
  const appTheme = useTheme()
  const t: Theme = forceScheme === 'dark' ? DARK : appTheme
  const mode = resolveGlassMode(appTheme.reduceTransparency)

  const shape: ViewStyle = { borderRadius: radius, overflow: 'hidden' }
  const edge: ViewStyle = { borderWidth: 1, borderColor: t.glass.border }

  if (mode === 'liquid') {
    return (
      <GlassView
        glassEffectStyle={level === 'thin' ? 'clear' : 'regular'}
        colorScheme={t.scheme}
        isInteractive={interactive}
        // Thick glass carries paragraphs: tint it toward the surface for legibility.
        tintColor={level === 'thick' ? rgba(t.glass.tint.thick) : undefined}
        style={[shape, style]}
        {...rest}
      >
        {children}
      </GlassView>
    )
  }

  if (mode === 'opaque') {
    return (
      <View
        style={[shape, edge, { backgroundColor: t.colors.surface }, style]}
        {...rest}
      >
        {children}
      </View>
    )
  }

  const shadow: ViewStyle =
    level === 'thin'
      ? {}
      : {
          shadowColor: t.glass.shadow.color,
          shadowOpacity: t.glass.shadow.opacity,
          shadowRadius: t.glass.shadow.radius,
          shadowOffset: { width: 0, height: t.glass.shadow.offsetY },
          elevation: 6,
        }

  return (
    // Outer view carries the shadow (it can't be clipped); inner clips the layers.
    <View style={[{ borderRadius: radius }, shadow, style]} {...rest}>
      <View style={[shape, edge, { flexGrow: 1 }]}>
        {mode === 'blur' ? (
          <BlurView
            intensity={BLUR_INTENSITY[level]}
            tint={BLUR_TINT[t.scheme][level]}
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              start: 0,
              end: 0,
            }}
          />
        ) : null}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            start: 0,
            end: 0,
            // Blur already supplies most of the material; on Android the tint is the material.
            backgroundColor: rgba(
              mode === 'blur'
                ? withAlpha(t.glass.tint[level], 0.5)
                : t.glass.tint.thick,
            ),
          }}
        />
        <LinearGradient
          pointerEvents="none"
          colors={t.glass.specular}
          style={{
            position: 'absolute',
            top: 0,
            start: 0,
            end: 0,
            height: '45%',
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            start: radius / 2,
            end: radius / 2,
            height: 1,
            backgroundColor: t.glass.rim,
          }}
        />
        {children}
      </View>
    </View>
  )
}

function withAlpha(
  [r, g, b, a]: readonly [number, number, number, number],
  factor: number,
) {
  return [r, g, b, a * factor] as const
}
