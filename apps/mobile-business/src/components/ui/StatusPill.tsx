import { View } from 'react-native'
import { radius, space, useTheme } from '@/theme'
import { AppText } from './AppText'

/** Open or closed, by dot shape and word, never by colour alone (filled dot = open, hollow = closed). */
export function StatusPill({ open, label }: { open: boolean; label: string }) {
  const { colors } = useTheme()
  const fg = open ? colors.open : colors.closed
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: space.sm,
        backgroundColor: open ? colors.openSoft : colors.surface2,
        borderRadius: radius.pill,
        paddingHorizontal: space.md,
        paddingVertical: space.xs,
      }}
    >
      <View
        style={{
          width: 10,
          height: 10,
          borderRadius: radius.pill,
          backgroundColor: open ? colors.live : 'transparent',
          borderWidth: open ? 0 : 2,
          borderColor: fg,
        }}
      />
      <AppText variant="label" style={{ color: fg }}>
        {label}
      </AppText>
    </View>
  )
}
