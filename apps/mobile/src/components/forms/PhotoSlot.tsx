import { Image, Pressable, StyleSheet } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Text } from '@/components/ui'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** Tap to take (or retake) a photo; shows it once there is one. */
export function PhotoSlot({
  uri,
  emptyLabel,
  onPress,
}: {
  uri?: string | null
  emptyLabel: string
  onPress: () => void
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={uri ? `${emptyLabel} (غيّر الصورة)` : emptyLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.slot, !uri && styles.empty, pressed && styles.pressed]}
    >
      {uri ? (
        <Image source={{ uri }} style={styles.image} resizeMode="cover" />
      ) : (
        <>
          <Ionicons name="camera-outline" size={28} color={colors.ink2} />
          <Text variant="label" color="ink2">
            {emptyLabel}
          </Text>
        </>
      )}
    </Pressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    slot: {
      aspectRatio: 16 / 9,
      borderRadius: radius.md,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
      backgroundColor: t.colors.surface,
    },
    empty: { borderWidth: 1, borderStyle: 'dashed', borderColor: t.colors.ink3 },
    pressed: { opacity: 0.85 },
    image: { width: '100%', height: '100%' },
  })
