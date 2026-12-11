import { View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme } from '@/theme'
import { AppText } from './AppText'

interface Props {
  icon: React.ComponentProps<typeof Ionicons>['name']
  title: string
  description: string
  /** Small status chip under the text, e.g. "قريباً". */
  badge?: string
  /** An action under the text, e.g. a retry button. */
  children?: React.ReactNode
}

export function EmptyState({ icon, title, description, badge, children }: Props) {
  const { colors } = useTheme()
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: space.xxl,
        gap: space.md,
      }}
    >
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: radius.xl,
          backgroundColor: colors.brandSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={32} color={colors.brandText} />
      </View>
      <AppText variant="heading" center>
        {title}
      </AppText>
      <AppText variant="body" tone="ink2" center>
        {description}
      </AppText>
      {badge ? (
        <View
          style={{
            backgroundColor: colors.surface2,
            borderRadius: radius.pill,
            paddingHorizontal: space.lg,
            paddingVertical: space.xs,
          }}
        >
          <AppText variant="label" tone="ink2">
            {badge}
          </AppText>
        </View>
      ) : null}
      {children}
    </View>
  )
}
