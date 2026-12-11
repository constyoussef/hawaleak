import { View } from 'react-native'
import { space } from '@/theme'
import { Chip } from '@/components/ui'
import { roleLabel } from '@/lib/roles'
import { ASSIGNABLE_ROLES, type AssignableRole } from '@/lib/team'

export function RoleChips({ value, onChange }: { value: AssignableRole; onChange: (r: AssignableRole) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {ASSIGNABLE_ROLES.map((r) => (
        <Chip key={r} label={roleLabel(r)} selected={r === value} onPress={() => onChange(r)} />
      ))}
    </View>
  )
}
