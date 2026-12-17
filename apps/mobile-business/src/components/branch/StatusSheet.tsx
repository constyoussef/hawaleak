import { Pressable, View } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import { getBranchText, useBranchText } from '@/i18n/branch'
import { AppText, Banner, Sheet } from '@/components/ui'
import { untilPresets, type UntilPreset } from '@/lib/ownerStatus'
import { radius, space, useTheme } from '@/theme'

/** Arabic copy, kept for existing callers; the sheet follows the active language. */
export const STATUS_SHEET_TEXT = {
  closeUntil: getBranchText('ar').status.closeUntil,
  openUntil: getBranchText('ar').status.openUntil,
} as const

/** "For how long?" presets for an open/closed override. */
export function StatusSheet({
  visible,
  isOpen,
  saving,
  error,
  onClose,
  onPick,
}: {
  visible: boolean
  isOpen: boolean
  saving: boolean
  error: string | null
  onClose: () => void
  onPick: (key: UntilPreset) => void
}) {
  const { colors } = useTheme()
  const { locale } = useLocale()
  const STATUS_SHEET_TEXT = useBranchText().status
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={isOpen ? STATUS_SHEET_TEXT.closeUntil : STATUS_SHEET_TEXT.openUntil}
    >
      <View style={{ gap: space.sm }}>
        {untilPresets(locale).map((p) => (
          <Pressable
            key={p.key}
            accessibilityRole="button"
            accessibilityLabel={p.label}
            disabled={saving}
            onPress={() => onPick(p.key)}
            style={({ pressed }) => ({
              minHeight: 56,
              justifyContent: 'center',
              paddingHorizontal: space.lg,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.separator,
              backgroundColor: pressed ? colors.brandSoft : colors.surface,
              opacity: saving ? 0.5 : 1,
            })}
          >
            <AppText variant="headline">{p.label}</AppText>
          </Pressable>
        ))}
      </View>
      {error ? <Banner variant="warning" message={error} /> : null}
    </Sheet>
  )
}
