import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { AppText } from '@/components/ui'
import { space, useTheme } from '@/theme'

/** A calm explanatory note inside a group: small info glyph and secondary text. */
export function InfoNote({ title, text }: { title?: string; text: string }) {
  const { colors } = useTheme()
  return (
    <View style={styles.row}>
      <Ionicons name="information-circle-outline" size={18} color={colors.ink3} style={styles.icon} />
      <View style={styles.texts}>
        {title ? (
          <AppText variant="label" color="ink">
            {title}
          </AppText>
        ) : null}
        <AppText variant="caption" color="ink2">
          {text}
        </AppText>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md, padding: space.lg },
  icon: { marginTop: space.hair },
  texts: { flex: 1, gap: space.xs },
})
