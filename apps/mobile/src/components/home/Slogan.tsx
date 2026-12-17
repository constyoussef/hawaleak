import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui'
import { useHomeStrings } from '@/i18n/home'
import { LOGO_GRADIENT, radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { linear } from '@/theme/gradients'

/** The arch: a half ring, drawn as a gradient disc with a canvas-coloured core and base cut out of it. */
const ARCH = 72
const STROKE = 6
const DOT = 12

/**
 * The slogan as the home's hero: two lines at `display`. The dot-and-arc motif
 * sits at the end of the first line and its dot lands on the last word.
 */
export function Slogan() {
  const styles = useThemedStyles(makeStyles)
  const s = useHomeStrings()
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={s.slogan.full}
      style={styles.box}
    >
      <Text variant="display" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {s.slogan.line1}
      </Text>
      <Text
        variant="display"
        color="brandText"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {s.slogan.line2}
      </Text>
      <Motif />
    </View>
  )
}

function Motif() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.motif}
    >
      <View style={styles.archClip}>
        <View style={styles.archDisc} />
        <View style={styles.archCore} />
      </View>
      <View style={[styles.dot, { backgroundColor: colors.warm }]} />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    box: { paddingTop: space.sm },
    motif: { position: 'absolute', top: 0, end: space.xs, width: ARCH, height: ARCH },
    archClip: { width: ARCH, height: ARCH / 2, overflow: 'hidden' },
    archDisc: {
      width: ARCH,
      height: ARCH,
      borderRadius: ARCH / 2,
      experimental_backgroundImage: linear(
        'to right',
        LOGO_GRADIENT.map((c, i): [string, string] => [c, `${(i / (LOGO_GRADIENT.length - 1)) * 100}%`]),
      ),
    },
    archCore: {
      position: 'absolute',
      top: STROKE,
      start: STROKE,
      width: ARCH - STROKE * 2,
      height: ARCH - STROKE * 2,
      borderRadius: radius.pill,
      backgroundColor: t.colors.canvas,
    },
    dot: {
      position: 'absolute',
      top: ARCH / 2 + space.sm,
      start: (ARCH - DOT) / 2,
      width: DOT,
      height: DOT,
      borderRadius: DOT / 2,
    },
  })
