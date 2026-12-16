import { ScrollView, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { useLocale } from '@hawaleak/i18n'
import { Chip, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { useCategories } from '@/hooks/useCategories'
import { definitionsFor, placeCategory } from '@/lib/categories'
import { displayName, distanceParts, formatDistance, statusHeadline } from '@/lib/format'
import { haptics } from '@/lib/haptics'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import type { WorldListProps } from '../world'
import { CallButton } from '../shared/CallButton'
import { isCollecting, useCategoryCount } from '../shared/Collecting'
import { filterDefinition, trueLabels } from '../shared/facts'
import { statusColor } from '../shared/StatusText'
import { useTint, type Tint } from '../shared/tint'
import { useWorldFilters, useWorldList } from '../shared/useWorldFilters'
import { WorldFlatList } from '../shared/WorldFlatList'
import { WorldTopBar } from '../shared/WorldTopBar'
import { useWorldsStrings } from '@/i18n/worlds'

type Icon = keyof typeof Ionicons.glyphMap

/** A literal glyph per known section; any other option the admin adds gets the basket. */
const SECTION_ICON: Record<string, Icon> = {
  produce: 'leaf',
  meat: 'restaurant',
  dairy: 'water',
  frozen: 'snow',
  bakery: 'cafe',
  cleaning: 'sparkles',
  baby: 'happy',
}

/**
 * "Need groceries at home?": shelves. The sections are drawn as a shelf you scroll
 * along, delivery and open-now are the two big switches, and the places are
 * dense practical rows with the distance first. Fast, bright, everyday.
 */
export function SupermarketWorld({ category, openNowParam }: WorldListProps) {
  const styles = useThemedStyles(makeStyles)
  const { locale } = useLocale()
  const t = useWorldsStrings()
  const tint = useTint(category.colorKey)
  const count = useCategoryCount(category.slug)
  const filters = useWorldFilters({ openNowParam, openNowDefault: false })
  const { flags, attrs, toggleFlag, setAttr, clear, anyFilter } = filters
  const list = useWorldList(category, filters)
  const collecting = isCollecting({ count, pending: list.query.isPending, loaded: list.items.length })
  const sections = filterDefinition(category.attributes, 'sections')
  const cards = filterDefinition(category.attributes, 'cards')

  const header = (
    <View style={styles.header}>
      <WorldTopBar solid />
      <View style={styles.pad}>
        <View accessible accessibilityRole="header" accessibilityLabel={t.supermarket.headerA11y}>
          <Text variant="largeHeading">{t.supermarket.headline}</Text>
        </View>
      </View>
      {collecting ? null : (
        <>
          {sections && sections.options.length > 0 ? (
            <View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelfRow}>
                {sections.options.map((o) => (
                  <Shelf
                    key={o.value}
                    label={locale === 'en' ? o.labelEn || o.labelAr : o.labelAr}
                    icon={SECTION_ICON[o.value] ?? 'basket'}
                    on={attrs.sections === o.value}
                    tint={tint}
                    onPress={() => setAttr('sections', attrs.sections === o.value ? null : o.value)}
                  />
                ))}
              </ScrollView>
              <View style={styles.board} />
            </View>
          ) : null}
          <View style={[styles.pad, styles.switches]}>
            <Switch
              icon="bicycle"
              label={t.common.delivers}
              on={flags.delivery}
              tint={tint}
              onPress={() => toggleFlag('delivery')}
            />
            <Switch
              icon="flash"
              label={t.common.openNow}
              on={flags.openNow}
              tint={tint}
              onPress={() => toggleFlag('openNow')}
            />
          </View>
          {cards ? (
            <View style={styles.pad}>
              <Chip
                label={locale === 'en' ? cards.labelEn || cards.labelAr : cards.labelAr}
                selected={attrs.cards === 'true'}
                onPress={() => setAttr('cards', attrs.cards === 'true' ? null : 'true')}
              />
            </View>
          ) : null}
        </>
      )}
    </View>
  )

  return (
    <WorldFlatList
      category={category}
      tint={tint}
      list={list}
      data={list.items}
      header={header}
      collecting={collecting}
      anyFilter={anyFilter}
      onClear={clear}
      renderItem={(p, i) => (
        <View>
          {i > 0 ? <View style={styles.rule} /> : null}
          <MarketRow place={p} tint={tint} />
        </View>
      )}
      empty={{
        title: t.supermarket.emptyTitle,
        helper: t.supermarket.emptyHelper,
        helperFiltered: t.supermarket.emptyFilteredHelper,
      }}
    />
  )
}

function Shelf({ label, icon, on, tint, onPress }: { label: string; icon: Icon; on: boolean; tint: Tint; onPress: () => void }) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={() => {
        haptics.selection()
        onPress()
      }}
      {...handlers}
      style={[styles.shelf, animatedStyle]}
    >
      <View style={[styles.shelfDisc, { backgroundColor: on ? tint.solid : tint.soft }]}>
        <Ionicons name={icon} size={30} color={on ? tint.onSolid : tint.fg} />
      </View>
      <Text variant="label" dense numberOfLines={2} style={[styles.shelfLabel, on && { color: colors.ink }]}>
        {label}
      </Text>
    </AnimatedPressable>
  )
}

function Switch({ icon, label, on, tint, onPress }: { icon: Icon; label: string; on: boolean; tint: Tint; onPress: () => void }) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={() => {
        haptics.selection()
        onPress()
      }}
      {...handlers}
      style={[
        styles.switch,
        on ? { backgroundColor: tint.solid, borderColor: tint.solid } : { backgroundColor: colors.surface, borderColor: colors.separator },
        animatedStyle,
      ]}
    >
      <Ionicons name={icon} size={24} color={on ? tint.onSolid : tint.fg} />
      <Text variant="headline" dense numberOfLines={1} style={[styles.flex, on ? { color: tint.onSolid } : undefined]}>
        {label}
      </Text>
      <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={on ? tint.onSolid : colors.ink3} />
    </AnimatedPressable>
  )
}

/** A supermarket: distance first (the thing you decide on), then the name, delivery and the call. */
function MarketRow({ place, tint }: { place: PublicPlace; tint: Tint }) {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const t = useWorldsStrings()
  const defs = definitionsFor(useCategories(), placeCategory(place).id)
  const name = displayName(place)
  const distance = place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null
  const parts = place.distanceKm !== undefined ? distanceParts(place.distanceKm) : null
  const { headline, caption, tone } = statusHeadline(place.openStatus)
  const facts = trueLabels(place, defs, ['cards']).map((f) => f.label)
  if (place.hasDelivery) facts.unshift(t.common.delivers)
  return (
    <View style={styles.row}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={[name, distance ? t.common.approxDistance({ distance }) : null, headline, caption, facts.join(t.common.commaSeparator)].filter(Boolean).join(t.common.commaSeparator)}
        onPress={() => router.push(`/place/${place.id}`)}
        style={styles.rowBody}
      >
        <View style={styles.dist}>
          {parts ? (
            <>
              <Text variant="numeralLarge" style={styles.distNum}>{`⁦${parts.value}⁩`}</Text>
              <Text variant="micro" color="ink2">
                {parts.unit}
              </Text>
            </>
          ) : (
            <Ionicons name="storefront-outline" size={24} color={tint.fg} />
          )}
        </View>
        <View style={styles.flex}>
          <Text variant="headline" numberOfLines={1}>
            {name}
          </Text>
          <Text variant="caption" color={statusColor(tone)} numberOfLines={1}>
            {[headline, caption].filter(Boolean).join(' · ')}
          </Text>
          {facts.length > 0 ? (
            <Text variant="caption" color="ink2" numberOfLines={1}>
              {facts.join(' · ')}
            </Text>
          ) : null}
        </View>
      </AnimatedPressable>
      {place.phone ? <CallButton phone={place.phone} placeId={place.id} name={name} tint={tint} /> : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    flex: { flex: 1 },
    pad: { paddingHorizontal: space.lg },
    header: { gap: space.lg, paddingTop: space.sm, paddingBottom: space.sm },
    shelfRow: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.lg },
    shelf: { width: 84, alignItems: 'center', gap: space.xs, paddingVertical: space.xs },
    shelfDisc: { width: 64, height: 64, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
    shelfLabel: { textAlign: 'center' },
    // The shelf board the sections stand on.
    board: { height: 6, marginHorizontal: space.sm, borderRadius: radius.pill, backgroundColor: t.colors.surface3 },
    switches: { flexDirection: 'row', gap: space.md },
    switch: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      minHeight: 60,
      paddingHorizontal: space.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
    },
    rule: { height: 1, marginHorizontal: space.lg, backgroundColor: t.colors.separator },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 68, paddingVertical: space.md, paddingHorizontal: space.lg },
    rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.lg },
    dist: { width: 56, alignItems: 'center' },
    distNum: { writingDirection: 'ltr' },
  })
