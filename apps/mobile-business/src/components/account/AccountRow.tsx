import { Pressable, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme } from '@/theme'
import { AppText } from '@/components/ui'

type IconName = React.ComponentProps<typeof Ionicons>['name']

interface Props {
  icon: IconName
  title: string
  /** Quiet text at the end of the row (the current value). */
  value?: string
  /** Colour of `value`. */
  valueTone?: 'ink3' | 'live' | 'danger'
  /** A second line under the title. */
  hint?: string
  /** Red icon and title: sign out, leave, archive. */
  destructive?: boolean
  /** Show a chevron (the row opens something). */
  chevron?: boolean
  /** An arrow-out icon instead of the chevron (opens a link outside the app). */
  external?: boolean
  onPress?: () => void
  disabled?: boolean
}

/** One 56-high row: an icon tile, a title, an optional value, and a chevron when it opens something. */
export function AccountRow({
  icon,
  title,
  value,
  valueTone = 'ink3',
  hint,
  destructive,
  chevron,
  external,
  onPress,
  disabled,
}: Props) {
  const { colors } = useTheme()
  const tint = destructive ? colors.danger : colors.brandText
  const content = (
    <>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: radius.sm,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: destructive ? colors.dangerSoft : colors.brandSoft,
        }}
      >
        <Ionicons name={icon} size={20} color={tint} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="body" tone={destructive ? 'danger' : 'ink'}>
          {title}
        </AppText>
        {hint ? (
          <AppText variant="caption" tone="ink2">
            {hint}
          </AppText>
        ) : null}
      </View>
      {value ? (
        <AppText variant="bodySmall" tone={valueTone} numberOfLines={1} style={{ maxWidth: '45%' }}>
          {value}
        </AppText>
      ) : null}
      {external ? (
        <Ionicons name="open-outline" size={16} color={colors.ink3} />
      ) : chevron ? (
        <Ionicons name="chevron-back" size={18} color={colors.ink3} />
      ) : null}
    </>
  )
  const style = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: space.md,
    minHeight: 56,
    paddingVertical: space.sm,
    paddingHorizontal: space.lg,
  }
  if (!onPress) return <View style={style}>{content}</View>
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [style, { backgroundColor: pressed ? colors.surface2 : 'transparent', opacity: disabled ? 0.5 : 1 }]}
    >
      {content}
    </Pressable>
  )
}
