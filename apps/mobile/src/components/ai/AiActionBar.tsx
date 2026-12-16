import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui'
import { AiChip } from './AiChip'
import { aiKey } from '@/i18n/ai'
import { displayName } from '@/lib/format'
import { space, useThemedStyles, type Theme } from '@/theme'
import type {
  ActionProposalItem,
  ClientAction,
  PlaceCardItem,
} from '@/lib/ai/types'

const ICON = {
  open_place: 'open-outline',
  directions: 'navigate-outline',
  call: 'call-outline',
  whatsapp: 'logo-whatsapp',
  save_place: 'bookmark-outline',
} as const satisfies Record<ClientAction, string>

export interface AiActionBarProps {
  items: ReadonlyArray<ActionProposalItem>
  places: Readonly<Record<string, PlaceCardItem>>
  onRun: (item: ActionProposalItem) => void
}

/** action_proposal: a hint, run by the user's tap. Only actions for a place that has a card are shown. */
export function AiActionBar({ items, places, onRun }: AiActionBarProps) {
  const themed = useThemedStyles(makeStyles)
  const placeIds = [...new Set(items.map((i) => i.placeId))].filter(
    (id) => places[id],
  )
  return (
    <View style={styles.box}>
      {placeIds.map((placeId) => {
        const place = places[placeId]
        if (!place) return null
        return (
          <View key={placeId} style={styles.group}>
            <Text variant="caption" color="ink2" numberOfLines={1}>
              {displayName(place)}
            </Text>
            <View style={styles.row}>
              {items
                .filter((i) => i.placeId === placeId)
                .map((item) => (
                  <AiChip
                    key={item.action}
                    label={aiKey(item.labelKey)}
                    icon={ICON[item.action]}
                    onPress={() => onRun(item)}
                    style={themed.chip}
                  />
                ))}
            </View>
          </View>
        )
      })}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    chip: { backgroundColor: t.colors.surface2, borderColor: t.colors.surface2 },
  })

const styles = StyleSheet.create({
  box: { gap: space.md },
  group: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
