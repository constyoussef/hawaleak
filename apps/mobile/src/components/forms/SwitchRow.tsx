import { Switch } from 'react-native'
import { ListRow } from '@/components/ui'
import { useTheme } from '@/theme'

/** A ListRow with a trailing switch; tapping the row flips it too. Use inside a ListSection. */
export function SwitchRow({
  title,
  subtitle,
  value,
  onChange,
}: {
  title: string
  subtitle?: string
  value: boolean
  onChange: (next: boolean) => void
}) {
  const { colors } = useTheme()
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      onPress={() => onChange(!value)}
      trailing={
        <Switch
          accessibilityLabel={title}
          value={value}
          onValueChange={onChange}
          trackColor={{ true: colors.brand, false: colors.surface3 }}
        />
      }
    />
  )
}
