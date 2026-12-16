import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { useLocale } from '@hawaleak/i18n'
import { SegmentedControl, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { useArea } from '@/hooks/useArea'
import { useCategories } from '@/hooks/useCategories'
import { definitionsFor, placeCategory } from '@/lib/categories'
import { displayName, distanceParts, statusHeadline } from '@/lib/format'
import { useWorldsStrings } from '@/i18n/worlds'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import type { WorldListProps } from '../world'
import { CallButton } from '../shared/CallButton'
import { isCollecting, useCategoryCount } from '../shared/Collecting'
import { filterDefinition, optionLabel, trueLabels } from '../shared/facts'
import { OptionChips } from '../shared/FilterBlocks'
import { statusColor } from '../shared/StatusText'
import { useTint, type Tint } from '../shared/tint'
import { useWorldFilters, useWorldList } from '../shared/useWorldFilters'
import { WorldFlatList } from '../shared/WorldFlatList'
import { WorldTopBar } from '../shared/WorldTopBar'
import { PoleStripe } from './PoleStripe'

const ALL = 'all'

/**
 * "Need a haircut?": who, then what. A segmented choice first (the options
 * of `barbershopType`), then the services as chips, then cards led by the
 * wait time and whether you can walk in or must book, with the chair count
 * and price band. Violet and graphic: the barber-pole stripe is its one motif.
 */
export function BarbershopWorld({ category, openNowParam }: WorldListProps) {
  const styles = useThemedStyles(makeStyles)
  const area = useArea()
  const { locale } = useLocale()
  const t = useWorldsStrings()
  const tint = useTint(category.colorKey)
  const count = useCategoryCount(category.slug)
  const filters = useWorldFilters({ openNowParam, openNowDefault: false })
  const { attrs, setAttr, clear, anyFilter } = filters
  const list = useWorldList(category, filters)
  const collecting = isCollecting({ count, pending: list.query.isPending, loaded: list.items.length })
  const who = filterDefinition(category.attributes, 'barbershopType')
  const services = filterDefinition(category.attributes, 'services')
  const areaName = area.data ? (locale === 'en' ? area.data.nameEn || area.data.nameAr : area.data.nameAr) : null

  const header = (
    <View style={styles.header}>
      <WorldTopBar solid />
      <View style={styles.pad}>
        <View accessible accessibilityRole="header" accessibilityLabel={t.barbershop.headerA11y}>
          <Text variant="display">{t.barbershop.headlineLine1}</Text>
          <Text variant="display" style={{ color: tint.fg }}>
            {t.barbershop.headlineLine2}
          </Text>
        </View>
        {areaName ? <Text variant="body" color="ink2">{t.common.inArea({ area: areaName })}</Text> : null}
      </View>
      {collecting ? null : (
        <>
          {who ? (
            <View style={styles.pad}>
              <Text variant="sectionHeading" accessibilityRole="header" style={styles.sectionTitle}>
                {t.barbershop.whoHeading}
              </Text>
              <SegmentedControl
                options={[
                  { value: ALL, label: t.common.all },
                  ...who.options.map((o) => ({
                    value: o.value,
                    label: locale === 'en' ? o.labelEn || o.labelAr : o.labelAr,
                  })),
                ]}
                value={attrs.barbershopType ?? ALL}
                onChange={(v) => setAttr('barbershopType', v === ALL ? null : v)}
              />
            </View>
          ) : null}
          {services ? (
            <View>
              <Text variant="sectionHeading" accessibilityRole="header" style={[styles.pad, styles.sectionTitle]}>
                {t.barbershop.whatHeading}
              </Text>
              <OptionChips def={services} value={attrs.services} onChange={(v) => setAttr('services', v)} />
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
      renderItem={(p) => <ShopCard place={p} tint={tint} />}
      empty={{
        title: t.barbershop.emptyTitle,
        helper: t.barbershop.emptyHelper,
        helperFiltered: t.barbershop.emptyFilteredHelper,
      }}
    />
  )
}

function ShopCard({ place, tint }: { place: PublicPlace; tint: Tint }) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const router = useRouter()
  const t = useWorldsStrings()
  const { handlers, animatedStyle } = useAnimatedPress()
  const defs = definitionsFor(useCategories(), placeCategory(place).id)
  const name = displayName(place)
  const wait = optionLabel(place, defs, 'waitTime')
  const price = optionLabel(place, defs, 'priceRange')
  const entry = trueLabels(place, defs, ['walkIn', 'booking'])
  const chairsRaw = place.attributes?.chairCount
  const chairs =
    typeof chairsRaw === 'string' && /^\d+$/.test(chairsRaw.trim())
      ? t.barbershop.chairsCount({ count: Number(chairsRaw) })
      : null
  const dist = place.distanceKm !== undefined ? distanceParts(place.distanceKm) : null
  const { headline, caption, tone } = statusHeadline(place.openStatus)
  const facts = [chairs, price].filter(Boolean) as string[]
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
      <PoleStripe tint={tint} />
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={[name, wait ? t.barbershop.waitA11y({ wait }) : null, ...entry.map((e) => e.label), ...facts, headline, caption]
          .filter(Boolean)
          .join(t.common.commaSeparator)}
        onPress={() => router.push(`/place/${place.id}`)}
        {...handlers}
        style={[styles.body, animatedStyle]}
      >
        {wait ? (
          <View style={styles.wait}>
            <Text variant="micro" color="ink2">
              {t.barbershop.waitLabel}
            </Text>
            <Text variant="heading" style={{ color: tint.fg }} numberOfLines={2}>
              {wait}
            </Text>
          </View>
        ) : null}
        <View style={styles.titleLine}>
          <Text variant="headline" numberOfLines={2} style={styles.flex}>
            {name}
          </Text>
          {dist ? <Text variant="numeral">{`⁦${dist.value}⁩ ${dist.unit}`}</Text> : null}
        </View>
        {entry.length > 0 ? (
          <View style={styles.entryRow}>
            {entry.map((e) => (
              <View key={e.key} style={[styles.entry, { backgroundColor: tint.soft }]}>
                <Ionicons name={e.key === 'walkIn' ? 'walk' : 'calendar-outline'} size={14} color={tint.fg} />
                <Text variant="micro">{e.label}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <Text variant="caption" color={statusColor(tone)} numberOfLines={1}>
          {[headline, caption, ...facts].filter(Boolean).join(' · ')}
        </Text>
      </AnimatedPressable>
      {place.phone ? <CallButton phone={place.phone} placeId={place.id} name={name} tint={tint} style={styles.call} /> : null}
    </View>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    flex: { flex: 1 },
    pad: { paddingHorizontal: space.lg },
    header: { gap: space.xl, paddingTop: space.sm, paddingBottom: space.lg },
    sectionTitle: { marginBottom: space.md },
    card: {
      marginHorizontal: space.lg,
      marginBottom: space.md,
      borderRadius: radius.lg,
      borderWidth: 1,
      overflow: 'hidden',
      minHeight: 120,
    },
    body: { gap: space.sm, paddingVertical: space.lg, paddingStart: space.lg + 12, paddingEnd: space.lg + 44 + space.sm },
    wait: { gap: space.hair },
    titleLine: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
    entryRow: { flexDirection: 'row', gap: space.sm },
    entry: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 26, paddingHorizontal: space.md, borderRadius: radius.pill },
    call: { position: 'absolute', end: space.md, bottom: space.md },
  })
