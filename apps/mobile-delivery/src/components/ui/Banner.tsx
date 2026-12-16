import { Pressable, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme } from '@/theme'
import { AppText } from './AppText'

interface BannerProps {
  text: string
  /** `info` is neutral, `warn` is for waiting-on-network, `danger` is for failures. */
  kind?: 'info' | 'warn' | 'danger'
  /** Shown as the dismiss hint; the whole banner is then pressable. */
  dismissLabel?: string
  onDismiss?: () => void
}

/** A short line above the content: a notice, "waiting for network", or an error. */
export function Banner({ text, kind = 'info', dismissLabel, onDismiss }: BannerProps) {
  const { colors } = useTheme()
  const tone = kind === 'danger' ? 'danger' : kind === 'warn' ? 'cash' : 'ink'
  const bg = kind === 'danger' ? colors.dangerSoft : kind === 'warn' ? colors.closingSoonSoft : colors.surface2
  const icon = kind === 'danger' ? 'alert-circle' : kind === 'warn' ? 'cloud-offline' : 'information-circle'
  const body = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        backgroundColor: bg,
        borderRadius: radius.lg,
        padding: space.lg,
        minHeight: 56,
      }}
    >
      <Ionicons name={icon} size={26} color={kind === 'info' ? colors.ink2 : tone === 'danger' ? colors.danger : colors.closingSoon} />
      <View style={{ flex: 1 }}>
        <AppText variant="body" tone={tone}>
          {text}
        </AppText>
        {dismissLabel ? (
          <AppText variant="caption" tone="ink2">
            {dismissLabel}
          </AppText>
        ) : null}
      </View>
    </View>
  )
  return onDismiss ? (
    <Pressable accessibilityRole="alert" accessibilityLabel={text} onPress={onDismiss}>
      {body}
    </Pressable>
  ) : (
    <View accessibilityRole="alert" accessibilityLabel={text}>
      {body}
    </View>
  )
}
