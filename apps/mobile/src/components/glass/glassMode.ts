import { Platform } from 'react-native'
import { isLiquidGlassAvailable } from 'expo-glass-effect'

/**
 * How glass renders on this device:
 * - `liquid`: iOS 26+ native Liquid Glass (UIGlassEffect)
 * - `blur`:   older iOS — system material blur + our tint, rim and highlight
 * - `tint`:   Android — no live blur (experimental and costly), tinted surface
 * - `opaque`: Reduce Transparency is on — solid surfaces, no see-through
 */
export type GlassMode = 'liquid' | 'blur' | 'tint' | 'opaque'

export function resolveGlassMode(reduceTransparency: boolean): GlassMode {
  if (reduceTransparency) return 'opaque'
  if (Platform.OS !== 'ios') return 'tint'
  return isLiquidGlassAvailable() ? 'liquid' : 'blur'
}
