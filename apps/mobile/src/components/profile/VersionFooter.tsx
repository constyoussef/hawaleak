import { Alert, Pressable, StyleSheet } from 'react-native'
import { AppText } from '@/components/ui'
import { useAccountStrings } from '@/i18n/account'
import { buildDetailsText, currentBuildDetails, currentVersionLabel } from '@/lib/buildInfo'
import { space } from '@/theme'

/** Centered muted version line (native version + JS_BUILD); long-press shows update id, channel, runtime and date for support. */
export function VersionFooter() {
  const label = currentVersionLabel()
  const t = useAccountStrings().version
  const showDetails = () =>
    Alert.alert(t.detailsTitle, buildDetailsText(currentBuildDetails()), [{ text: t.ok }])
  return (
    <Pressable
      accessibilityRole="text"
      accessibilityLabel={label}
      accessibilityHint={t.hint}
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
