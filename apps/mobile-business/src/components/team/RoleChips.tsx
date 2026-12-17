import { View } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import { space } from '@/theme'
import { Chip } from '@/components/ui'
import { roleLabel } from '@/lib/roles'
import { ASSIGNABLE_ROLES, type AssignableRole } from '@/lib/team'

export function RoleChips({ value, onChange }: { value: AssignableRole; onChange: (r: AssignableRole) => void }) {
  const { locale } = useLocale()
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {ASSIGNABLE_ROLES.map((r) => (
        <Chip key={r} label={roleLabel(r, locale)} selected={r === value} onPress={() => onChange(r)} />
      ))}
    </View>
  )
}
