import { View } from 'react-native'

/**
 * A soft fade drawn with stacked bands of one colour (no gradient library):
 * clear at the top edge, solid at the bottom, or the other way round.
 */
export function Scrim({
  color,
  height,
  reverse,
  steps = 14,
}: {
  color: string
  height: number
  reverse?: boolean
  steps?: number
}) {
  return (
    <View pointerEvents="none" style={{ height, width: '100%' }}>
      {Array.from({ length: steps }, (_, i) => {
        const t = (i + 1) / steps
        return (
          <View
            key={i}
            style={{ flex: 1, backgroundColor: color, opacity: (reverse ? 1 - t : t) ** 1.6 }}
          />
        )
      })}
    </View>
  )
}
