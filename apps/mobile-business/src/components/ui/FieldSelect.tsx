import { useState } from 'react'
import { FlatList, Pressable } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useBusinessAuth } from '@/i18n/businessAuth'
import { radius, space, useTheme } from '@/theme'
import { AppText } from './AppText'
import { Sheet } from './Sheet'

const ROW = 56

interface Props<T extends string | number> {
  label: string
  value: T | null
  options: readonly T[]
  format: (option: T) => string
  onChange: (option: T) => void
  placeholder?: string
  /** Dense rows: only the value shows (the label still names it for screen readers). */
  compact?: boolean
}

/** A field-like button (small label, big value) that opens a Sheet with one row per option. */
export function FieldSelect<T extends string | number>({
  label,
  value,
  options,
  format,
  onChange,
  placeholder,
  compact = false,
}: Props<T>) {
  const { colors } = useTheme()
  const auth = useBusinessAuth()
  const [open, setOpen] = useState(false)
  const current = value === null ? -1 : options.indexOf(value)
  const shown = value === null ? (placeholder ?? auth.ui.choose) : format(value)
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: compact ? 48 : 56,
          justifyContent: 'center',
          paddingHorizontal: compact ? space.sm : space.md,
          borderRadius: radius.sm,
          backgroundColor: pressed ? colors.surface2 : colors.surface,
          borderWidth: 1,
          borderColor: colors.separator,
        })}
      >
        {compact ? null : (
          <AppText variant="caption" tone="ink2" numberOfLines={1}>
            {label}
          </AppText>
        )}
        <AppText variant="headline" numberOfLines={compact ? 1 : 2} center={compact}>
          {shown}
        </AppText>
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
        <FlatList
          style={{ maxHeight: ROW * 7 }}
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
                style={{
                  height: ROW,
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: space.md,
                  borderRadius: radius.md,
                  backgroundColor: selected ? colors.brandSoft : 'transparent',
                }}
              >
                <AppText
                  variant="body"
                  numberOfLines={1}
                  style={{ flex: 1, color: selected ? colors.brandText : colors.ink }}
                >
                  {format(item)}
                </AppText>
                {selected ? <Ionicons name="checkmark" size={22} color={colors.brandText} /> : null}
              </Pressable>
            )
          }}
        />
      </Sheet>
    </>
  )
}
