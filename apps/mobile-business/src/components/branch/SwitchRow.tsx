import { Pressable, Switch } from 'react-native'
import { AppText } from '@/components/ui'
import { space, useTheme } from '@/theme'

/** A labelled row with a trailing switch; tapping the row flips it too. */
export function SwitchRow({
  title,
  value,
  onChange,
}: {
  title: string
  value: boolean
  onChange: (next: boolean) => void
}) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={{
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space.md,
      }}
    >
      <AppText variant="body" style={{ flex: 1 }}>
        {title}
      </AppText>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.live, false: colors.surface3 }}
        thumbColor={value ? colors.sign : colors.ink3}
        ios_backgroundColor={colors.surface3}
      />
    </Pressable>
  )
}
