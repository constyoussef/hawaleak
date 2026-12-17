import { StyleSheet, View } from 'react-native'
import type { AttributeDefinition } from '@hawaleak/types'
import { Chip, ListSection, SectionHeader, TextField } from '@/components/ui'
import { SwitchField } from './SwitchField'
import type { AttributeDraft } from '@/lib/attributeForm'
import { space } from '@/theme'
import { useStaffStrings } from '@/i18n/staff'

interface AttributeInputsProps {
  definitions: AttributeDefinition[]
  value: AttributeDraft
  onChange: (key: string, value: boolean | string | string[] | undefined) => void
}

/** Chips for a choice field, plus any saved value that isn't an option (staff still see it). */
function choices(def: AttributeDefinition, saved: unknown, legacyLabel: (value: string) => string) {
  const values = Array.isArray(saved) ? saved : typeof saved === 'string' && saved ? [saved] : []
  const legacy = values
    .filter((v): v is string => typeof v === 'string' && !def.options.some((o) => o.value === v))
    .map((v) => ({ value: v, label: legacyLabel(v) }))
  return [...def.options.map((o) => ({ value: o.value, label: o.labelAr })), ...legacy]
}

/**
 * A category's fields, built from its definitions (M1.2): choices and text
 * first, then the yes/no fields together as switches.
 */
export function AttributeInputs({ definitions, value, onChange }: AttributeInputsProps) {
  const staff = useStaffStrings()
  const legacyLabel = (v: string) => staff.legacyValue({ value: v })
  const sorted = [...definitions].sort((a, b) => a.sort - b.sort)
  const bools = sorted.filter((d) => d.type === 'BOOL')
  const others = sorted.filter((d) => d.type !== 'BOOL')

  return (
    <>
      {others.map((def) => {
        const v = value[def.key]
        switch (def.type) {
          case 'CHOICE':
            return (
              <View key={def.key} style={styles.section}>
                <SectionHeader title={def.labelAr} />
                <View style={styles.chips}>
                  {choices(def, v, legacyLabel).map((o) => (
                    <Chip
                      key={o.value}
                      label={o.label}
                      selected={v === o.value}
                      onPress={() => onChange(def.key, v === o.value ? undefined : o.value)}
                    />
                  ))}
                </View>
              </View>
            )
          case 'MULTI_CHOICE': {
            const selected = Array.isArray(v) ? v : []
            return (
              <View key={def.key} style={styles.section}>
                <SectionHeader title={def.labelAr} />
                <View style={styles.chips}>
                  {choices(def, v, legacyLabel).map((o) => {
                    const on = selected.includes(o.value)
                    return (
                      <Chip
                        key={o.value}
                        label={o.label}
                        selected={on}
                        onPress={() =>
                          onChange(def.key, on ? selected.filter((x) => x !== o.value) : [...selected, o.value])
                        }
                      />
                    )
                  })}
                </View>
              </View>
            )
          }
          case 'NUMBER':
            return (
              <TextField
                key={def.key}
                label={def.unit ? `${def.labelAr} (${def.unit})` : def.labelAr}
                keyboardType="decimal-pad"
                ltr
                value={typeof v === 'string' ? v : ''}
                onChangeText={(text) => onChange(def.key, text)}
              />
            )
          default:
            return (
              <TextField
                key={def.key}
                label={def.labelAr}
                maxLength={200}
                value={typeof v === 'string' ? v : ''}
                onChangeText={(text) => onChange(def.key, text)}
              />
            )
        }
      })}
      {bools.length > 0 ? (
        <ListSection>
          {bools.map((def) => (
            <SwitchField
              key={def.key}
              title={def.labelAr}
              value={value[def.key] === true}
              onChange={(on) => onChange(def.key, on)}
            />
          ))}
        </ListSection>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
