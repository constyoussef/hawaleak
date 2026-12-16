import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { AppText } from '@/components/ui'
import { space, useTheme } from '@/theme'

/** An account-tab section: icon + title header over its content. */
export function ProfileGroup({
  icon,
  title,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap
  title: string
  children: ReactNode
}) {
  const { colors } = useTheme()
  return (
    <View style={styles.group}>
      <View
        style={styles.header}
        accessible
        accessibilityRole="header"
        accessibilityLabel={title}
      >
        <Ionicons name={icon} size={18} color={colors.brandText} />
        <AppText variant="label" color="ink2">{title}</AppText>
      </View>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
})
