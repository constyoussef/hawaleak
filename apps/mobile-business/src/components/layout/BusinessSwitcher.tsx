import { useState } from 'react'
import { Modal, Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useBranchText } from '@/i18n/branch'
import { getBusinessAccount, useBusinessAccount } from '@/i18n/businessAccount'
import { radius, space, useTheme } from '@/theme'
import { AppText } from '@/components/ui'
import { selectCurrent, useBusinessStore } from '@/store/useBusinessStore'

/** Arabic copy, kept for existing callers; the switcher follows the active language. */
export const SWITCHER_TITLE = getBusinessAccount('ar').text.switchTitle

/** Header pill: the current business; with several, it opens a list to switch. */
export function BusinessSwitcher() {
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)
  const SWITCHER_TITLE = useBusinessAccount().text.switchTitle
  const closeLabel = useBranchText().common.close
  const items = useBusinessStore((s) => s.items)
  const currentId = useBusinessStore((s) => s.currentId)
  const select = useBusinessStore((s) => s.select)
  const current = selectCurrent({ items, currentId })
  if (!current) return null

  const nameOf = (b: { name: string; nameAr: string | null }) => b.nameAr || b.name
  const multiple = items.length > 1

  const pill = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        backgroundColor: colors.surface2,
        borderRadius: radius.pill,
        paddingHorizontal: space.lg,
        paddingVertical: space.sm,
      }}
    >
      <Ionicons name="storefront-outline" size={16} color={colors.ink2} />
      <AppText variant="label" tone="ink2">
        {nameOf(current.business)}
      </AppText>
      {multiple ? <Ionicons name="chevron-down" size={14} color={colors.ink3} /> : null}
    </View>
  )

  if (!multiple) return pill

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${nameOf(current.business)} · ${SWITCHER_TITLE}`}
        onPress={() => setOpen(true)}
      >
        {pill}
      </Pressable>
      <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}>
        <Pressable
          accessibilityLabel={closeLabel}
          onPress={() => setOpen(false)}
          style={{ flex: 1, justifyContent: 'center', padding: space.xl }}
        >
          <View
            pointerEvents="none"
            style={{ ...StyleSheet.absoluteFill, backgroundColor: colors.ink, opacity: 0.4 }}
          />
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
              padding: space.lg,
              gap: space.sm,
            }}
          >
            <AppText variant="headline">{SWITCHER_TITLE}</AppText>
            {items.map((m) => {
              const selected = m.business.id === current.business.id
              return (
                <Pressable
                  key={m.business.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    select(m.business.id)
                    setOpen(false)
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: space.md,
                    borderRadius: radius.md,
                    backgroundColor: selected ? colors.brandSoft : colors.surface2,
                  }}
                >
                  <AppText variant="body">{nameOf(m.business)}</AppText>
                  {selected ? <Ionicons name="checkmark" size={18} color={colors.brandText} /> : null}
                </Pressable>
              )
            })}
          </View>
        </Pressable>
      </Modal>
    </>
  )
}
