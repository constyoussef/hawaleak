import type { ViewStyle } from 'react-native'

type BackgroundImage = NonNullable<ViewStyle['experimental_backgroundImage']>
type Image = Extract<BackgroundImage, ReadonlyArray<unknown>>

/** A stop: a colour, and where it sits ("0%" .. "100%"). */
export type Stop = readonly [color: string, at: string]

/** `experimental_backgroundImage` linear gradient (RN 0.86, New Architecture). */
export const linear = (direction: string, stops: readonly Stop[]): Image => [
  {
    type: 'linear-gradient',
    direction,
    colorStops: stops.map(([color, at]) => ({ color, positions: [at] })),
  },
]

/** A circular glow centred in its box: `centre` fading to `edge` at the box side. */
export const glow = (centre: string, edge: string): Image => [
  {
    type: 'radial-gradient',
    shape: 'circle',
    size: 'closest-side',
    position: { top: '50%', left: '50%' },
    colorStops: [
      { color: centre, positions: ['0%'] },
      { color: edge, positions: ['100%'] },
    ],
  },
]

/** Fills the parent (`StyleSheet.absoluteFillObject` is gone in RN 0.86). */
export const FILL = { position: 'absolute', top: 0, start: 0, end: 0, bottom: 0 } as const
