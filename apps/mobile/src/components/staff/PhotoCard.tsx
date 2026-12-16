import { Image, Pressable, StyleSheet } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Text } from '@/components/ui'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { useStaffStrings } from '@/i18n/staff'

/** Tap to take (or retake) a photo: a dashed surface card until there is one, then the photo. */
export function PhotoCard({
  uri,
  emptyLabel,
  onPress,
}: {
  uri?: string | null
  emptyLabel: string
  onPress: () => void
}) {
  const { colors } = useTheme()
  const staff = useStaffStrings()
  const styles = useThemedStyles(makeStyles)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={uri ? staff.changePhotoA11y({ label: emptyLabel }) : emptyLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.slot, !uri && styles.empty, pressed && styles.pressed]}
    >
      {uri ? (
        <Image source={{ uri }} style={styles.image} resizeMode="cover" />
      ) : (
        <>
          <Ionicons name="camera-outline" size={28} color={colors.ink2} />
          <Text variant="headline">{emptyLabel}</Text>
        </>
      )}
    </Pressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    slot: {
      minHeight: 120,
      aspectRatio: 16 / 9,
      borderRadius: radius.lg,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
      backgroundColor: t.colors.surface,
    },
    empty: { borderWidth: 2, borderStyle: 'dashed', borderColor: t.colors.separator },
    pressed: { opacity: 0.85 },
    image: { width: '100%', height: '100%' },
  })
