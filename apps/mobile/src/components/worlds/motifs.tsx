import { StyleSheet, View } from 'react-native'
import { Arc } from '@/components/ui'
import { radius } from '@/theme'
import type { TileMotifProps } from './world'

/** Every motif fits one 96 square, drawn from plain Views in the world's tint (no SVG). Decorative. */
const BOX = 96

/** Pharmacy: a cross. */
export function CrossMotif({ tint }: TileMotifProps) {
  return (
    <View style={styles.box}>
      <View style={[styles.bar, { width: 22, height: 74, backgroundColor: tint }]} />
      <View style={[styles.bar, { width: 74, height: 22, backgroundColor: tint }]} />
    </View>
  )
}

/** Restaurant: a plate seen from above, as rings. */
export function RingsMotif({ tint }: TileMotifProps) {
  return (
    <View style={styles.box}>
      {[88, 62, 36].map((d) => (
        <View
          key={d}
          style={[styles.center, { width: d, height: d, borderRadius: d / 2, borderWidth: 3, borderColor: tint }]}
        />
      ))}
    </View>
  )
}

/** Clinic: a heartbeat line as bars. */
export function PulseMotif({ tint }: TileMotifProps) {
  const heights = [18, 34, 70, 26, 52, 22]
  return (
    <View style={[styles.box, styles.row]}>
      {heights.map((h, i) => (
        <View key={i} style={[styles.bar, { width: 8, height: h, backgroundColor: tint }]} />
      ))}
    </View>
  )
}

/** Cafe: steam rising, as two arcs. */
export function SteamMotif({ tint }: TileMotifProps) {
  return (
    <View style={styles.box}>
      <Arc size={56} thickness={5} tint={tint} quarters={2} rotate={90} style={styles.steamA} />
      <Arc size={56} thickness={5} tint={tint} quarters={2} rotate={-90} style={styles.steamB} />
    </View>
  )
}

/** Barbershop: the barber pole's diagonal stripes. */
export function StripesMotif({ tint }: TileMotifProps) {
  return (
    <View style={[styles.box, styles.clip, styles.round]}>
      {[-40, -10, 20, 50, 80].map((x) => (
        <View
          key={x}
          style={[styles.stripe, { start: x, backgroundColor: tint }]}
        />
      ))}
    </View>
  )
}

/** Gym: a barbell, plates and bar. */
export function BarbellMotif({ tint }: TileMotifProps) {
  return (
    <View style={[styles.box, styles.row]}>
      <View style={[styles.bar, { width: 16, height: 60, backgroundColor: tint }]} />
      <View style={[styles.bar, { width: 14, height: 40, backgroundColor: tint }]} />
      <View style={{ width: 20, height: 6, backgroundColor: tint }} />
      <View style={[styles.bar, { width: 14, height: 40, backgroundColor: tint }]} />
      <View style={[styles.bar, { width: 16, height: 60, backgroundColor: tint }]} />
    </View>
  )
}

/** Lab: a request sheet's tick lines. */
export function TickLinesMotif({ tint }: TileMotifProps) {
  return (
    <View style={[styles.box, styles.col]}>
      {[70, 54, 62].map((w, i) => (
        <View key={i} style={styles.tickRow}>
          <View style={{ width: 16, height: 16, borderRadius: radius.xs, borderWidth: 3, borderColor: tint }} />
          <View style={{ width: w, height: 4, borderRadius: 2, backgroundColor: tint }} />
        </View>
      ))}
    </View>
  )
}

/** Supermarket: shelves with goods on them. */
export function ShelvesMotif({ tint }: TileMotifProps) {
  return (
    <View style={[styles.box, styles.col]}>
      {[0, 1, 2].map((r) => (
        <View key={r} style={styles.shelfRow}>
          {[22, 14, 26, 18].slice(r % 2).map((h, i) => (
            <View key={i} style={{ width: 14, height: h, borderRadius: radius.xs, backgroundColor: tint }} />
          ))}
          <View style={[styles.shelfBoard, { backgroundColor: tint }]} />
        </View>
      ))}
    </View>
  )
}

/** Makeup: overlapping swatch dots. */
export function SwatchMotif({ tint }: TileMotifProps) {
  return (
    <View style={styles.box}>
      {[
        { d: 56, x: -14, y: -10, o: 1 },
        { d: 44, x: 16, y: 14, o: 0.6 },
        { d: 30, x: -2, y: 26, o: 0.35 },
      ].map((c, i) => (
        <View
          key={i}
          style={[styles.center, { width: c.d, height: c.d, borderRadius: c.d / 2, backgroundColor: tint, opacity: c.o, transform: [{ translateX: c.x }, { translateY: c.y }] }]}
        />
      ))}
    </View>
  )
}

/** Any category without a motif of its own (added in the admin): the arc. */
export function ArcMotif({ tint }: TileMotifProps) {
  return (
    <View style={styles.box}>
      <Arc size={84} thickness={6} tint={tint} quarters={2} rotate={-35} />
    </View>
  )
}

const styles = StyleSheet.create({
  box: { width: BOX, height: BOX, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  center: { position: 'absolute' },
  col: { gap: 10, justifyContent: 'center', alignItems: 'flex-start', paddingStart: 10 },
  tickRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shelfRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 26 },
  shelfBoard: { position: 'absolute', bottom: 0, start: 0, end: 0, height: 3 },
  bar: { borderRadius: radius.xs },
  clip: { overflow: 'hidden' },
  round: { borderRadius: BOX / 2 },
  stripe: {
    position: 'absolute',
    top: -30,
    width: 12,
    height: 160,
    transform: [{ rotate: '35deg' }],
  },
  steamA: { position: 'absolute', top: 4, start: 6 },
  steamB: { position: 'absolute', bottom: 4, end: 6 },
})
