import { StyleSheet } from 'react-native'
import Animated, { type AnimatedStyle } from 'react-native-reanimated'
import type { StyleProp, ViewStyle } from 'react-native'
import { useRouter } from 'expo-router'
import { useLocale } from '@hawaleak/i18n'
import { IconButton, SaveButton, Text } from '@/components/ui'
import { usePlaceStrings } from '@/i18n/place'
import { space, useThemedStyles, type Theme } from '@/theme'

/** The place page's collapsed top bar: back, the name, save. Fades in through `barStyle` (see useCollapsingHeader). */
export function PlaceTopBar({
  name,
  saved,
  onToggleSave,
  onShare,
  visible,
  barStyle,
  top,
  height,
}: {
  name: string
  saved: boolean
  onToggleSave: () => void
  onShare?: () => void
  visible: boolean
  barStyle: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>
  /** Status bar inset. */
  top: number
  /** Inset plus bar height. */
  height: number
}) {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { isRTL } = useLocale()
  const t = usePlaceStrings()
  return (
    <Animated.View
      testID="place-top-bar"
      pointerEvents={visible ? 'auto' : 'none'}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      style={[styles.bar, { paddingTop: top, height }, barStyle]}
    >
      <IconButton
        icon={isRTL ? 'chevron-forward' : 'chevron-back'}
        iconSize={24}
        accessibilityLabel={t.back}
        onPress={() => router.back()}
      />
      <Text variant="sectionHeading" numberOfLines={1} style={styles.title}>
        {name}
      </Text>
      {onShare ? (
        <IconButton icon="share-outline" accessibilityLabel={t.share} onPress={onShare} />
      ) : null}
      <SaveButton
        saved={saved}
        accessibilityLabel={saved ? t.removeFromSaved : t.save}
        onToggle={onToggleSave}
      />
    </Animated.View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    bar: {
      position: 'absolute',
      top: 0,
      start: 0,
      end: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.lg,
      backgroundColor: t.colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: t.colors.separator,
    },
    title: { flex: 1 },
  })
