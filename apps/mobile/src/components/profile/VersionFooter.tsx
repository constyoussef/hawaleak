import { Alert, Pressable, StyleSheet } from 'react-native'
import { AppText } from '@/components/ui'
import { buildDetailsText, currentBuildDetails, currentVersionLabel } from '@/lib/buildInfo'
import { space } from '@/theme'

/** Centered muted version line; long-press shows update id, channel, runtime and date for support. */
export function VersionFooter() {
  const label = currentVersionLabel()
  const showDetails = () =>
    Alert.alert('تفاصيل البناء', buildDetailsText(currentBuildDetails()), [{ text: 'تمام' }])
  return (
    <Pressable
      accessibilityRole="text"
      accessibilityLabel={label}
      accessibilityHint="اضغط مطولاً لعرض تفاصيل البناء"
      onLongPress={showDetails}
      style={styles.footer}
    >
      <AppText variant="caption" color="ink3" style={styles.text}>
        {label}
      </AppText>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  footer: { minHeight: 44, justifyContent: 'center', paddingVertical: space.sm },
  text: { textAlign: 'center' },
})
