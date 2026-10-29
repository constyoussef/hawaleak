import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { BottomTabBarProps } from 'expo-router/js-tabs'
import { AppText } from '@/components/ui'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

type IconName = keyof typeof Ionicons.glyphMap

const ICONS: Record<string, { on: IconName; off: IconName }> = {
  index: { on: 'home', off: 'home-outline' },
  map: { on: 'map', off: 'map-outline' },
  saved: { on: 'bookmark', off: 'bookmark-outline' },
  profile: { on: 'person', off: 'person-outline' },
}

/**
 * Custom JS tab bar: a solid raised surface that looks the same on iOS and
 * Android. A plain row, so the forced RTL puts the first tab on the right.
 */
export function TabBar({
  state,
  descriptors,
  navigation,
  insets,
}: BottomTabBarProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)

  return (
    <View
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.sm) }]}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index
        const { options } = descriptors[route.key]
        const label = options.title ?? route.name
        const icon = ICONS[route.name] ?? ICONS.index

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          })
          if (!focused && !event.defaultPrevented)
            navigation.navigate(route.name, route.params)
        }

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: focused }}
            onPress={onPress}
            onLongPress={() =>
              navigation.emit({ type: 'tabLongPress', target: route.key })
            }
            style={styles.item}
          >
            <View style={[styles.pill, focused && styles.pillOn]}>
              <Ionicons
                name={focused ? icon.on : icon.off}
                size={22}
                color={focused ? colors.accent : colors.ink3}
              />
            </View>
            <AppText variant="caption" color={focused ? 'accent' : 'ink3'}>
              {label}
            </AppText>
          </Pressable>
        )
      })}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      paddingTop: space.sm,
      paddingHorizontal: space.sm,
      backgroundColor: t.colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.colors.hairline,
      ...t.elevation.raised,
      shadowOffset: { width: 0, height: -4 }, // casts upward
    },
    item: { flex: 1, alignItems: 'center', gap: 2, minHeight: 44 },
    pill: {
      width: 56,
      height: 30,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillOn: { backgroundColor: t.colors.brandSoft },
  })
