import { View } from 'react-native'
import type { BusinessBranch } from '@hawaleak/types'
import { space } from '@/theme'
import { Chip } from '@/components/ui'
import { nameOf } from '@/lib/team'

/** Pick some branches; none picked means every branch. */
export function BranchChips({
  branches,
  selected,
  onChange,
}: {
  branches: readonly BusinessBranch[]
  selected: readonly string[]
  onChange: (ids: string[]) => void
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {branches.map((b) => {
        const on = selected.includes(b.id)
        return (
          <Chip
            key={b.id}
            label={nameOf(b)}
            selected={on}
            onPress={() => onChange(on ? selected.filter((x) => x !== b.id) : [...selected, b.id])}
          />
        )
      })}
    </View>
  )
}
