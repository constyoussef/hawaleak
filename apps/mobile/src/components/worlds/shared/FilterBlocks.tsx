import { ScrollView, StyleSheet } from 'react-native'
import type { AttributeDefinition } from '@hawaleak/types'
import { Chip } from '@/components/ui'
import { space } from '@/theme'

/**
 * One chip per option of a multi-choice (or choice) field, in the admin's
 * order. The world decides where it sits; the options are never hardcoded.
 * `wrap` lays them in rows instead of a scroller.
 */
export function OptionChips({
  def,
  value,
  onChange,
  wrap = false,
}: {
  def: AttributeDefinition
  value: string | undefined
  onChange: (v: string | null) => void
  wrap?: boolean
}) {
  const chips = def.options.map((o) => (
    <Chip key={o.value} label={o.labelAr} selected={value === o.value} onPress={() => onChange(value === o.value ? null : o.value)} />
  ))
  if (wrap) return <>{chips}</>
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {chips}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.lg },
})
