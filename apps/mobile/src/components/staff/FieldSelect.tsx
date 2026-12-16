import { useState } from 'react'
import { FlatList, Pressable, StyleSheet } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Sheet, Text } from '@/components/ui'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { useStaffStrings } from '@/i18n/staff'

const ROW = 56

export interface FieldSelectProps<T extends string | number> {
  label: string
  value: T | null
  options: readonly T[]
  format: (option: T) => string
  onChange: (option: T) => void
  /** Text when nothing is chosen yet. */
  placeholder?: string
  /** Dense rows: only the value shows in the field (the label still names it for screen readers). */
  compact?: boolean
}

/**
 * A field-like button (small label, big value) that opens a Sheet with one
 * row per option; the current one is ticked (brandSoft + brandText) and
 * scrolled into view. No native picker.
 */
export function FieldSelect<T extends string | number>({
  label,
  value,
  options,
  format,
  onChange,
  placeholder: placeholderProp,
  compact = false,
}: FieldSelectProps<T>) {
  const choose = useStaffStrings().choose
  const placeholder = placeholderProp ?? choose
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const [open, setOpen] = useState(false)
  const current = value === null ? -1 : options.indexOf(value)
  const shown = value === null ? placeholder : format(value)

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.button, compact && styles.compact, pressed && styles.pressed]}
      >
        {compact ? null : (
          <Text variant="caption" color="ink2" dense numberOfLines={1}>
            {label}
          </Text>
        )}
        <Text variant="headline" dense numberOfLines={1} style={compact ? styles.center : undefined}>
          {shown}
        </Text>
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
        <FlatList
          style={styles.list}
          data={options}
          keyExtractor={(o) => String(o)}
          initialScrollIndex={Math.max(0, current - 2)}
          getItemLayout={(_, i) => ({ length: ROW, offset: ROW * i, index: i })}
          renderItem={({ item }) => {
            const selected = item === value
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  onChange(item)
                  setOpen(false)
                }}
                style={({ pressed }) => [
                  styles.row,
                  selected && styles.rowSelected,
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  variant="bodyLarge"
                  color={selected ? 'brandText' : 'ink'}
                  dense
                  numberOfLines={1}
                  style={styles.rowText}
                >
                  {format(item)}
                </Text>
                {selected ? <Ionicons name="checkmark" size={22} color={colors.brandText} /> : null}
              </Pressable>
            )
          }}
        />
      </Sheet>
    </>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    button: {
      flex: 1,
      minHeight: 56,
      justifyContent: 'center',
      paddingHorizontal: space.md,
      borderRadius: radius.sm,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
    },
    compact: { minHeight: 48, paddingHorizontal: space.sm },
    center: { textAlign: 'center' },
    pressed: { backgroundColor: t.colors.surface2 },
    list: { maxHeight: ROW * 7 },
    row: {
      height: ROW,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: space.md,
      borderRadius: radius.md,
    },
    rowSelected: { backgroundColor: t.colors.brandSoft },
    rowText: { flex: 1 },
  })
