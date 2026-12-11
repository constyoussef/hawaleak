import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { BottomTabBarProps } from 'expo-router/js-tabs'
import { AppText } from '@/components/ui'
import {
  FONT,
  radius,
  space,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'

type IconName = keyof typeof Ionicons.glyphMap

const ICONS: Record<string, { on: IconName; off: IconName }> = {
  index: { on: 'home', off: 'home-outline' },
  map: { on: 'map', off: 'map-outline' },
  saved: { on: 'bookmark', off: 'bookmark-outline' },
  profile: { on: 'person', off: 'person-outline' },
}

/**
 * Custom JS tab bar: a solid surface with a 1px separator on top and `raised`
 * elevation, the same on iOS and Android. A plain row, so the forced RTL puts
 * the first tab on the right. The active tab is a filled glyph on a brandSoft
 * pill with a peach dot at its top-end corner.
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
                color={focused ? colors.brandText : colors.ink2}
              />
              {focused ? (
                <View
                  testID="tab-active-dot"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={styles.dot}
                />
              ) : null}
            </View>
            <AppText
              variant="caption"
              dense
              color={focused ? 'brandText' : 'ink2'}
              style={focused ? styles.labelOn : undefined}
            >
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
      borderTopWidth: 1,
      borderTopColor: t.colors.separator,
      ...t.elevation.raised,
    },
    item: { flex: 1, alignItems: 'center', gap: space.hair, minHeight: 44 },
    pill: {
      width: 56,
      height: 32,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pillOn: { backgroundColor: t.colors.brandSoft },
    dot: {
      position: 'absolute',
      top: 3,
      end: 8,
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: t.colors.warm,
    },
    labelOn: { fontFamily: FONT.semibold },
  })
