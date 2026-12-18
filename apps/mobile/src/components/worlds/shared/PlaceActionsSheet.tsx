import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { PublicPlace } from '@hawaleak/types'
import { Text } from '@/components/ui'
import { Sheet } from '@/components/ui/Sheet'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { useSavePlace } from '@/hooks/usePlaceActions'
import { useWorldsSharedStrings } from '@/i18n/worldsShared'
import { haptics } from '@/lib/haptics'
import { space, useTheme } from '@/theme'
import { useSavedStore } from '@/store/useSavedStore'
import { runPlaceAction } from './placeActions'

export interface PlaceActionsSheetProps {
  place: PublicPlace
  name: string
  visible: boolean
  onClose: () => void
  onOpenDetails: () => void
}

function ActionItem({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const { colors } = useTheme()
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} {...handlers} style={[styles.item, animatedStyle]}>
      <Ionicons name={icon} size={22} color={colors.ink} />
      <Text variant="body" numberOfLines={1} style={styles.label}>
        {label}
      </Text>
    </AnimatedPressable>
  )
}

/** The long-press menu of a place row: only the actions the place's data supports. */
export function PlaceActionsSheet({ place, name, visible, onClose, onOpenDetails }: PlaceActionsSheetProps) {
  const t = useWorldsSharedStrings()
  const save = useSavePlace()
  const saved = useSavedStore((s) => !!s.saved[place.id])
  const then = (fn: () => void) => () => {
    onClose()
    fn()
  }
  return (
    <Sheet visible={visible} onClose={onClose} title={name}>
      <View style={styles.list}>
        {place.phone ? <ActionItem icon="call" label={t.call} onPress={then(() => void runPlaceAction('call', place))} /> : null}
        {place.whatsapp ? <ActionItem icon="logo-whatsapp" label={t.whatsapp} onPress={then(() => void runPlaceAction('whatsapp', place))} /> : null}
        <ActionItem icon="navigate" label={t.directions} onPress={then(() => void runPlaceAction('directions', place))} />
        <ActionItem
          icon={saved ? 'bookmark' : 'bookmark-outline'}
          label={saved ? t.removeFromSaved : t.save}
          onPress={then(() => {
            if (!saved) haptics.light()
            save.mutate({ id: place.id, on: !saved })
          })}
        />
        <ActionItem icon="information-circle-outline" label={t.openDetails} onPress={then(onOpenDetails)} />
      </View>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  list: { gap: space.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingHorizontal: space.sm },
  label: { flex: 1 },
})
