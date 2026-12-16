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
          width: 96,
          height: 96,
          borderRadius: radius.xl,
          backgroundColor: colors.panel,
          borderWidth: 1,
          borderColor: colors.panelBorder,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: colors.brand,
          shadowOpacity: 0.5,
          shadowRadius: 24,
          shadowOffset: { width: 0, height: 8 },
          elevation: 6,
        }}
      >
        <Ionicons name={icon} size={40} color={colors.brandText} />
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
            backgroundColor: colors.brandSoft,
            borderRadius: radius.pill,
            paddingHorizontal: space.lg,
            paddingVertical: space.xs,
          }}
        >
          <AppText variant="label" tone="brand">
            {badge}
          </AppText>
        </View>
      ) : null}
      {children}
    </View>
  )
}
