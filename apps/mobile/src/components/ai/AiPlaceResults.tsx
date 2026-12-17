import { memo, useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Ionicons } from '@expo/vector-icons'
import {
  CategoryIcon,
  SectionHeader,
  Surface,
  Text,
  type TextColor,
} from '@/components/ui'
import { AiChip } from './AiChip'
import { ai, aiKey } from '@/i18n/ai'
import { useCategories } from '@/hooks/useCategories'
import { displayName } from '@/lib/format'
import { haptics } from '@/lib/haptics'
import { useSavedStore } from '@/store/useSavedStore'
import { AiOpenStatus } from './AiOpenStatus'
import { PressScale } from './PressScale'
import { useAiMotion } from './motion'
import {
  radius,
  space,
  useTheme,
  useThemedStyles,
  type Palette,
  type Theme,
} from '@/theme'
import type { OpenStatus } from '@hawaleak/types'
import type {
  ActionProposalItem,
  AvailabilityState,
  ClientAction,
  Confidence,
  PlaceCardItem,
} from '@/lib/ai/types'

const ACTION_ICON = {
  open_place: 'open-outline',
  directions: 'navigate-outline',
  call: 'call-outline',
  whatsapp: 'logo-whatsapp',
  save_place: 'bookmark-outline',
} as const satisfies Record<ClientAction, string>

const MAX_ACTIONS = 3

/** Icon and colour of a category slug. Slugs the app does not know show the neutral disc. */
const CATEGORY_LOOK: Record<string, { icon: string; colorKey: string }> = {
  pharmacy: { icon: 'medkit-outline', colorKey: 'teal' },
  stationery: { icon: 'print-outline', colorKey: 'blue' },
  bookshop: { icon: 'book-outline', colorKey: 'brown' },
  grocery: { icon: 'basket-outline', colorKey: 'orange' },
}

const categoryLabel = (slug: string): string | null =>
  slug in ai.category ? ai.category[slug as keyof typeof ai.category] : null

interface CategoryLook {
  icon?: string
  colorKey?: string
  label: string | null
}

/** Icon, colour and name of a slug: the app's own categories (data), then the sample ones, else neutral. */
export function lookFor(
  slug: string,
  categories: ReadonlyArray<{
    slug: string
    icon: string
    colorKey: string
    nameAr: string
  }>,
): CategoryLook {
  const known = categories.find((c) => c.slug === slug)
  if (known)
    return { icon: known.icon, colorKey: known.colorKey, label: known.nameAr }
  return { ...CATEGORY_LOOK[slug], label: categoryLabel(slug) }
}

/** Confidence is a soft pill: icon shape plus words, never colour alone. */
const CONFIDENCE: Record<
  Confidence,
  { icon: keyof typeof Ionicons.glyphMap; bg: keyof Palette; fg: TextColor }
> = {
  high: { icon: 'checkmark-circle-outline', bg: 'openSoft', fg: 'open' },
  medium: { icon: 'help-circle-outline', bg: 'infoSoft', fg: 'info' },
  low: { icon: 'remove-circle-outline', bg: 'surface2', fg: 'ink2' },
}

const toOpenStatus = (item: PlaceCardItem): OpenStatus | null =>
  item.openNow === null
    ? null
    : {
        openNow: item.openNow,
        ...(item.closesAt ? { closesAt: item.closesAt } : {}),
        ...(item.opensAt ? { opensAt: item.opensAt } : {}),
      }

/** The availability line. `unknown` never reads as a yes (location-and-search.md section 10). */
const availabilityText = (state: AvailabilityState) => ai.availability[state]

export interface AiPlaceResultsProps {
  items: ReadonlyArray<PlaceCardItem>
  headingKey?: string
  /** True when a medicineUnknown notice is in the message: a pharmacy is never a "may have it". */
  hideConfidence: boolean
  onSelect: (placeId: string) => void
  /** Proposals for these places show as pills inside each card (at most 3 per card). */
  actions?: ReadonlyArray<ActionProposalItem>
  onAction?: (item: ActionProposalItem) => void
  /** The card highlighted from the map. */
  selectedPlaceId?: string | null
}

/** place_cards: one white card per place, in the order the server sent. */
export function AiPlaceResults({
  items,
  headingKey,
  hideConfidence,
  onSelect,
  actions = [],
  onAction,
  selectedPlaceId = null,
}: AiPlaceResultsProps) {
  const categories = useCategories()
  // The first card landing is felt once.
  useEffect(() => {
    if (items.length > 0) haptics.light()
  }, [])
  return (
    <View style={styles.list}>
      {headingKey ? <SectionHeader title={aiKey(headingKey)} /> : null}
      {items.map((item, index) => (
        <AiPlaceCard
          key={item.placeId}
          item={item}
          look={lookFor(item.categorySlug, categories)}
          index={index}
          selected={item.placeId === selectedPlaceId}
          hideConfidence={hideConfidence}
          actions={actions
            .filter((a) => a.placeId === item.placeId)
            .slice(0, MAX_ACTIONS)}
          onAction={onAction}
          onPress={() => onSelect(item.placeId)}
        />
      ))}
    </View>
  )
}

const AiPlaceCard = memo(function AiPlaceCard({
  item,
  look,
  index,
  selected,
  hideConfidence,
  actions,
  onAction,
  onPress,
}: {
  item: PlaceCardItem
  look: CategoryLook
  index: number
  selected: boolean
  hideConfidence: boolean
  actions: ReadonlyArray<ActionProposalItem>
  onAction?: (item: ActionProposalItem) => void
  onPress: () => void
}) {
  const { colors } = useTheme()
  const { rise, pop, layout } = useAiMotion()
  const themed = useThemedStyles(makeStyles)
  const category = look.label
  const name = displayName(item)
  const distance =
    item.distanceKm !== null
      ? ai.distance.about({ km: item.distanceKm.toFixed(1) })
      : null
  const saved = useSavedStore((s) => !!s.saved[item.placeId])
  const confidence = CONFIDENCE[item.confidence]
  const availability = availabilityText(item.availability)
  const label = [name, category, distance, availability]
    .filter(Boolean)
    .join('. ')
  return (
    <Animated.View entering={rise(index)} layout={layout}>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
      >
        <Surface
          variant="raised"
          radius={radius.xl}
          style={[
            styles.card,
            selected && { borderColor: colors.brandText, borderWidth: 2 },
          ]}
        >
          <View style={styles.top}>
            <CategoryIcon icon={look.icon} colorKey={look.colorKey} size={44} />
            <View style={styles.title}>
              <Text variant="headline" numberOfLines={2}>
                {name}
              </Text>
              {category ? (
                <Text variant="caption" color="ink2">
                  {category}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={styles.meta}>
            <AiOpenStatus status={toOpenStatus(item)} />
            {distance ? (
              <Text variant="caption" color="ink2">
                {distance}
              </Text>
            ) : null}
          </View>

          {item.matchedOffering ? (
            <View style={styles.offering}>
              <Text variant="caption" color="ink3">
                {ai.match.offering}
              </Text>
              <Text
                variant="bodySmall"
                numberOfLines={2}
                style={styles.offeringText}
              >
                {item.matchedOffering}
              </Text>
            </View>
          ) : null}

          {hideConfidence ? null : (
            <Animated.View
              entering={pop(index * 70 + 280)}
              style={[
                themed.pill,
                { backgroundColor: colors[confidence.bg] as string },
              ]}
            >
              <Ionicons
                name={confidence.icon}
                size={14}
                color={colors[confidence.fg]}
              />
              <Text variant="micro" dense color={confidence.fg}>
                {ai.confidence[item.confidence]}
              </Text>
            </Animated.View>
          )}

          <View style={styles.availability}>
            <Ionicons name="call-outline" size={16} color={colors.ink3} />
            <Text
              variant="caption"
              color="ink3"
              style={styles.availabilityText}
            >
              {availability}
            </Text>
          </View>

          {actions.length > 0 ? (
            <View style={styles.actions}>
              {actions.map((a) => (
                <AiChip
                  key={a.action}
                  label={
                    a.action === 'save_place' && saved
                      ? ai.action.saved
                      : aiKey(a.labelKey)
                  }
                  icon={
                    a.action === 'save_place' && saved
                      ? 'bookmark'
                      : ACTION_ICON[a.action]
                  }
                  selected={a.action === 'save_place' && saved}
                  onPress={() => onAction?.(a)}
                  style={themed.chip}
                />
              ))}
            </View>
          ) : null}
        </Surface>
      </PressScale>
    </Animated.View>
  )
})

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    chip: {
      backgroundColor: t.colors.surface2,
      borderColor: t.colors.surface2,
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: space.xs + 2,
      minHeight: 28,
      paddingHorizontal: space.md,
      borderRadius: radius.pill,
    },
  })

const styles = StyleSheet.create({
  list: { gap: space.lg },
  card: { padding: space.lg, gap: space.sm },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { flex: 1, gap: 2 },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: space.lg,
    rowGap: space.xs,
  },
  offering: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  offeringText: { flex: 1 },
  availability: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  availabilityText: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
