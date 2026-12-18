import { Linking, Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Text } from '@/components/ui'
import { useHomeStrings } from '@/i18n/home'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

/**
 * One quiet line under the search bar while location is off: asks in
 * context instead of at launch. "Turn on" opens the system prompt; once the
 * system will not ask again, "Settings" opens the app's settings page.
 */
export function LocationRow({
  canAskAgain,
  onRequest,
}: {
  canAskAgain: boolean
  onRequest: () => void
}) {
  const { colors } = useTheme()
  const s = useHomeStrings()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.row} testID="home-location-row">
      <Ionicons name="location-outline" size={20} color={colors.ink2} />
      <Text variant="bodySmall" color="ink2" numberOfLines={2} style={styles.text}>
        {s.locationPrompt}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={canAskAgain ? s.locationTurnOn : s.locationSettings}
        onPress={canAskAgain ? onRequest : () => void Linking.openSettings()}
        style={styles.action}
      >
        <Text variant="label" color="brandText">
          {canAskAgain ? s.locationTurnOn : s.locationSettings}
        </Text>
      </Pressable>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      minHeight: 44,
      paddingStart: space.md,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    text: { flex: 1 },
    action: {
      minHeight: 44,
      minWidth: 44,
      paddingHorizontal: space.md,
      justifyContent: 'center',
      alignItems: 'center',
    },
  })
