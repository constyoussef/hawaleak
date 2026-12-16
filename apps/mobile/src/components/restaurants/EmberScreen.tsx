import { useState, type ReactNode } from 'react'
import {
  Image,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { MediaStatusBar } from '@/components/layout/MediaStatusBar'
import {
  EMBER,
  GLASS,
  ThemeProvider,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { FILL, glow, linear } from '@/theme/gradients'

export interface EmberScreenProps {
  /** A photo to blur softly into the top of the page (the first restaurant's cover). */
  photo?: string | null
  /** Draw the backdrop here (default). Pass false to render `EmberBackdrop` yourself from inside, when the photo comes from data. */
  backdrop?: boolean
  children: ReactNode
  style?: StyleProp<ViewStyle>
}

const HIDDEN = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const

/** Height of the ambient backdrop at the top of the page. */
const BACKDROP = 560

/**
 * The restaurants experience's page: always the Ember theme (whatever the
 * user picked), a light status bar, the canvas, and an ambient backdrop: the
 * given photo heavily blurred at low opacity, two soft amber glows, all
 * fading into the canvas. The backdrop is decoration: hidden from screen
 * readers and never takes touches.
 */
export function EmberScreen({ photo, backdrop = true, children, style }: EmberScreenProps) {
  return (
    <ThemeProvider theme={EMBER}>
      <Frame photo={photo} backdrop={backdrop} style={style}>
        {children}
      </Frame>
    </ThemeProvider>
  )
}

function Frame({ photo, backdrop, children, style }: EmberScreenProps) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View testID="ember-screen" style={[styles.root, style]}>
      <MediaStatusBar />
      {backdrop ? <EmberBackdrop photo={photo} /> : null}
      {children}
    </View>
  )
}

/** The ambient backdrop. Everything in it fades to fully transparent before its edge (no seam). Reads the Ember theme: render it inside `EmberScreen`. */
export function EmberBackdrop({ photo }: { photo?: string | null }) {
  const styles = useThemedStyles(makeStyles)
  const [failed, setFailed] = useState<string | null>(null)
  const showPhoto = !!photo && failed !== photo
  return (
    <View pointerEvents="none" style={styles.backdrop} {...HIDDEN}>
      {showPhoto ? (
        <Image
          testID="ember-backdrop-photo"
          source={{ uri: photo }}
          blurRadius={40}
          resizeMode="cover"
          onError={() => setFailed(photo)}
          style={styles.photo}
        />
      ) : null}
      <View style={styles.glowTop} />
      <View style={styles.glowSide} />
      <View style={styles.fade} />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: t.colors.canvas },
    backdrop: {
      position: 'absolute',
      top: 0,
      start: 0,
      end: 0,
      height: BACKDROP,
    },
    photo: { ...FILL, opacity: 0.3 },
    glowTop: {
      position: 'absolute',
      top: -150,
      end: -120,
      width: 420,
      height: 420,
      experimental_backgroundImage: glow(GLASS.glow[0], GLASS.glow[1]),
    },
    glowSide: {
      position: 'absolute',
      top: 120,
      start: -170,
      width: 340,
      height: 340,
      experimental_backgroundImage: glow(GLASS.glowSoft[0], GLASS.glowSoft[1]),
    },
    fade: {
      ...FILL,
      experimental_backgroundImage: linear('to bottom', [
        [GLASS.scrim[0], '25%'],
        [GLASS.scrim[2], '100%'],
      ]),
    },
  })
