/** 4-point spacing scale. The legacy names (xs..xxxl) keep their values. */
export const space = {
  hair: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
  giant: 48,
  max: 64,
} as const

/** `xl` is kept for compatibility with older screens. */
export const radius = { xs: 6, sm: 10, md: 14, lg: 20, xl: 24, pill: 999 } as const

export type TypeVariantName =
  | 'largeTitle'
  | 'title1'
  | 'title2'
  | 'headline'
  | 'body'
  | 'callout'
  | 'label'
  | 'caption'
  | 'micro'

export interface TypeStyle {
  fontSize: number
  lineHeight: number
  /** Numeric weight; each platform maps it to its own font family. */
  weight: 400 | 500 | 600 | 700
}

/** IBM Plex Sans Arabic scale. Platform-agnostic: no font family here. */
export const typeScale: Record<TypeVariantName, TypeStyle> = {
  largeTitle: { fontSize: 30, lineHeight: 42, weight: 700 },
  title1: { fontSize: 22, lineHeight: 32, weight: 700 },
  title2: { fontSize: 18, lineHeight: 28, weight: 600 },
  headline: { fontSize: 16, lineHeight: 24, weight: 600 },
  body: { fontSize: 16, lineHeight: 26, weight: 400 },
  callout: { fontSize: 15, lineHeight: 24, weight: 400 },
  label: { fontSize: 14, lineHeight: 20, weight: 500 },
  caption: { fontSize: 13, lineHeight: 20, weight: 400 },
  micro: { fontSize: 12, lineHeight: 16, weight: 500 },
}
