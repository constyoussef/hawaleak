import { Pressable } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme } from '@/theme'
import { AppText, Sheet } from '@/components/ui'
import { useBusinessAccount } from '@/i18n/businessAccount'
import { nameOf } from '@/lib/team'
import { selectCurrent, useBusinessStore } from '@/store/useBusinessStore'

/** Pick another business of the same account; the choice is remembered (useBusinessStore.select). */
export function SwitchBusinessSheet({
  visible,
  onClose,
}: {
  visible: boolean
  onClose: () => void
}) {
  const { colors } = useTheme()
  const ACCOUNT_TEXT = useBusinessAccount().text
  const items = useBusinessStore((s) => s.items)
  const currentId = useBusinessStore((s) => s.currentId)
  const select = useBusinessStore((s) => s.select)
  const current = selectCurrent({ items, currentId })
  return (
    <Sheet visible={visible} onClose={onClose} title={ACCOUNT_TEXT.switchTitle}>
      {items.map((m) => {
        const selected = m.business.id === current?.business.id
        return (
          <Pressable
            key={m.business.id}
            accessibilityRole="radio"
            accessibilityLabel={nameOf(m.business)}
            accessibilityState={{ selected }}
            onPress={() => {
              select(m.business.id)
              onClose()
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              minHeight: 52,
              paddingHorizontal: space.md,
              borderRadius: radius.md,
              backgroundColor: selected ? colors.brandSoft : colors.surface2,
            }}
          >
            <AppText variant="body">{nameOf(m.business)}</AppText>
            {selected ? (
              <Ionicons name="checkmark" size={20} color={colors.brandText} />
            ) : null}
          </Pressable>
        )
      })}
    </Sheet>
  )
}
