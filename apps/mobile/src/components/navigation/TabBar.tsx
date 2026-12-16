import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { BottomTabBarProps } from 'expo-router/js-tabs'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppText } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { linear } from '@/theme/gradients'
import {
  ACCENT,
  FONT,
  withAlpha,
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

const BAR_HEIGHT = 64
/** Gap kept between the last content and the floating bar. */
const CONTENT_GAP = space.md

const bottomMargin = (safeBottom: number) => Math.max(safeBottom, space.md)

/**
 * Total bottom space scroll content must leave so nothing hides behind the
 * floating tab bar: bar height + its bottom margin + a gap. Use it as the
 * `paddingBottom` of a tab screen's ScrollView/FlatList content.
 */
export function useTabBarInset(): number {
  const { bottom } = useSafeAreaInsets()
  return BAR_HEIGHT + bottomMargin(bottom) + CONTENT_GAP
}

/**
 * Custom JS tab bar: an inset floating bar (solid, no blur) with `xl` radius,
 * `raised` elevation and a hairline separator border, absolutely positioned so
 * content scrolls underneath (see `useTabBarInset`). A plain row, so the forced
 * RTL puts the first tab on the right. The active tab is a filled glyph on a brandSoft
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

  // The map has the Mapbox logo just above the bar: no fade over it.
  const onMap = state.routes[state.index]?.name === 'map'
  const fade = BAR_HEIGHT + bottomMargin(insets.bottom) + space.xxl
  return (
    <>
    {/* Content scrolls under the floating bar: fade it into the canvas so it never collides with the bar. */}
    {onMap ? null : (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.fade,
        {
          height: fade,
          experimental_backgroundImage: linear('to bottom', [
            [withAlpha(colors.canvas, 0), '0%'],
            [withAlpha(colors.canvas, 0.92), '55%'],
            [colors.canvas, '100%'],
          ]),
        },
      ]}
    />
    )}
    <View
      style={[styles.bar, { bottom: bottomMargin(insets.bottom) }]}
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
          if (!focused && !event.defaultPrevented) {
            haptics.selection()
            navigation.navigate(route.name, route.params)
          }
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
    </>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    fade: { position: 'absolute', bottom: 0, start: 0, end: 0 },
    bar: {
      position: 'absolute',
      start: space.lg,
      end: space.lg,
      height: BAR_HEIGHT,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: space.sm,
      borderRadius: radius.xl,
      backgroundColor: t.colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.colors.separator,
      ...t.elevation.raised,
    },
    item: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.hair,
      minHeight: 44,
    },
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
      backgroundColor: ACCENT.pink,
    },
    labelOn: { fontFamily: FONT.semibold },
  })
