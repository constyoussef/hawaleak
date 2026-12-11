import { useState, type ReactNode } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Arc, Text, isIconName, useCategoryAccent } from '@/components/ui'
import { MEDIA, radius, typeScale, useThemedStyles, type Theme } from '@/theme'

export interface PlaceCoverProps {
  imageUrl?: string | null
  /** Category colour key; unknown / missing -> neutral. */
  colorKey?: string | null
  /** Ionicons glyph name for the category. */
  icon?: string | null
  /** The category word set large behind the icon on a photo-less cover. */
  categoryWord: string
  /** Overlay buttons (back, share, save), laid over the cover. */
  children?: ReactNode
}

const HIDDEN = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const

/**
 * A place's cover. With a photo: full-bleed 4:3 with an ink veil so overlay
 * buttons read. Without: the typographic cover (category tint, the category
 * word huge and faint, an arc, and the category icon on a disc). All
 * decoration is hidden from screen readers; `children` stay reachable.
 */
export function PlaceCover({
  imageUrl,
  colorKey,
  icon,
  categoryWord,
  children,
}: PlaceCoverProps) {
  const styles = useThemedStyles(makeStyles)
  const accent = useCategoryAccent(colorKey)
  const [failed, setFailed] = useState(false)
  const photo = !!imageUrl && !failed

  if (photo) {
    return (
      <View testID="place-cover-photo" style={styles.photo}>
        <Image
          source={{ uri: imageUrl }}
          resizeMode="cover"
          onError={() => setFailed(true)}
          style={StyleSheet.absoluteFill}
          {...HIDDEN}
        />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.veil]} {...HIDDEN} />
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {children}
        </View>
      </View>
    )
  }

  const glyph = isIconName(icon) ? icon : 'ellipse-outline'
  return (
    <View
      testID="place-cover-typographic"
      style={[styles.typographic, { backgroundColor: accent.bg }]}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill} {...HIDDEN}>
        <View testID="place-cover-word-wrap" style={styles.wordWrap}>
          <Text variant="coverWord" style={[styles.word, { color: accent.fg }]}>
            {categoryWord}
          </Text>
        </View>
        <Arc
          size={180}
          thickness={3}
          tint={accent.fg}
          opacity={0.45}
          style={styles.arc}
        />
        <View style={styles.disc}>
          <Ionicons name={glyph} size={30} color={accent.fg} />
        </View>
      </View>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {children}
      </View>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    photo: {
      width: '100%',
      aspectRatio: 4 / 3,
      overflow: 'hidden',
      backgroundColor: t.colors.surface3,
    },
    veil: { backgroundColor: MEDIA.veil },
    typographic: { width: '100%', height: 232, overflow: 'hidden' },
    // Far wider than any screen so iOS never constrains (and truncates) the
    // word; the cover's overflow crop trims it instead.
    wordWrap: {
      position: 'absolute',
      bottom: -typeScale.coverWord.lineHeight * 0.18,
      start: 12,
      width: 1200,
      flexDirection: 'row',
      justifyContent: 'flex-start',
    },
    word: { flexShrink: 0, opacity: 0.1 },
    arc: { position: 'absolute', top: -60, end: -50 },
    disc: {
      position: 'absolute',
      bottom: 20,
      start: 20,
      width: 64,
      height: 64,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.surface,
      ...t.elevation.card,
    },
  })
