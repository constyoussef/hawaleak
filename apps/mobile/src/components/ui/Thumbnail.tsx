import { useState } from 'react'
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, useTheme, useThemedStyles, type Theme } from '@/theme'
import type { IconName } from './CategoryIcon'

export interface ThumbnailProps {
  uri?: string | null
  size?: number
  radius?: number
  /** Shown when there is no image or it fails to load. */
  fallbackIcon?: IconName
  style?: StyleProp<ViewStyle>
}

/** Square image with a surface3 placeholder; decorative (hidden from screen readers). */
export function Thumbnail({
  uri,
  size = 56,
  radius: r = radius.md,
  fallbackIcon = 'image-outline',
  style,
}: ThumbnailProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const [failed, setFailed] = useState(false)
  const showImage = !!uri && !failed
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, { width: size, height: size, borderRadius: r }, style]}
    >
      {showImage ? (
        <Image
          source={{ uri }}
          resizeMode="cover"
          onError={() => setFailed(true)}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <Ionicons name={fallbackIcon} size={Math.round(size * 0.4)} color={colors.ink3} />
      )}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    box: {
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      backgroundColor: t.colors.surface3,
    },
  })
