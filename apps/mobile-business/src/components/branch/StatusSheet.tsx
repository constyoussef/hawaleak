import { Pressable, View } from 'react-native'
import { AppText, Banner, Sheet } from '@/components/ui'
import { UNTIL_PRESETS, type UntilPreset } from '@/lib/ownerStatus'
import { radius, space, useTheme } from '@/theme'

export const STATUS_SHEET_TEXT = {
  closeUntil: 'مقفول لحد إمتى؟',
  openUntil: 'فاتح لحد إمتى؟',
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
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={isOpen ? STATUS_SHEET_TEXT.closeUntil : STATUS_SHEET_TEXT.openUntil}
    >
      <View style={{ gap: space.sm }}>
        {UNTIL_PRESETS.map((p) => (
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
