import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Banner, Text } from '@/components/ui'
import { aiKey } from '@/i18n/ai'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import type { NoticePayload } from '@/lib/ai/types'

/** A notice part: info or warning, worded by key (`ai.notice.<noticeKey>`). The medicine note is a larger highlighted block (AiMessage puts it first). */
export function AiNotice({ payload }: { payload: NoticePayload }) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const message = aiKey(`ai.notice.${payload.noticeKey}`, payload.params)
  if (payload.noticeKey === 'medicineUnknown') {
    return (
      <View testID="medicine-note" accessibilityRole="alert" style={styles.note}>
        <Ionicons name="medkit-outline" size={24} color={colors.closingSoon} />
        <Text variant="body" style={styles.noteText}>
          {message}
        </Text>
      </View>
    )
  }
  return <Banner variant={payload.level === 'warning' ? 'warning' : 'info'} message={message} />
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    note: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      padding: space.lg,
      borderRadius: radius.lg,
      backgroundColor: t.colors.closingSoonSoft,
    },
    noteText: { flex: 1 },
  })
