import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme } from '@/theme'
import { AppText } from '@/components/ui'
import { Scrim } from '@/components/shop/Scrim'

type IconName = React.ComponentProps<typeof Ionicons>['name']

/**
 * The top of a tab screen: a soft blue glow, an icon tile, a big title and a
 * quiet line under it. Same family as the shop front's night stage.
 */
export function ScreenHeader({ title, subtitle, icon }: { title: string; subtitle?: string; icon: IconName }) {
  const { colors } = useTheme()
  return (
    <View style={{ overflow: 'hidden', paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.lg }}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View
          style={{
            position: 'absolute',
            top: -240,
            alignSelf: 'center',
            width: 520,
            height: 520,
            borderRadius: 260,
            backgroundColor: colors.glowBlue,
          }}
        />
        <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}>
          <Scrim color={colors.canvas} height={40} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: radius.md,
            backgroundColor: colors.panel,
            borderWidth: 1,
            borderColor: colors.panelBorder,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={icon} size={26} color={colors.brandText} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="title" numberOfLines={1} accessibilityRole="header">
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="body" tone="ink2">
              {subtitle}
            </AppText>
          ) : null}
        </View>
      </View>
    </View>
  )
}
