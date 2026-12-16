import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { AttributeDefinition } from '@hawaleak/types'
import { Text } from '@/components/ui'
import { useArea } from '@/hooks/useArea'
import { attributeFilterChips } from '@/lib/categories'
import { isNightInCairo } from '@/lib/format'
import { placesCount } from '@/lib/plurals'
import { radius, space, useThemedStyles, type Theme } from '@/theme'
import type { WorldListProps } from '../world'
import { isCollecting, useCategoryCount } from '../shared/Collecting'
import { PlaceRow } from '../shared/PlaceRow'
import { useTint } from '../shared/tint'
import { useWorldFilters, useWorldList } from '../shared/useWorldFilters'
import { WorldFlatList } from '../shared/WorldFlatList'
import { WorldTopBar } from '../shared/WorldTopBar'
import { AnswerPanel } from './AnswerPanel'
import { answerKicker, orderForNight, pickAnswer } from './answer'
import { ServiceChecks, type ServiceCheck } from './ServiceChecks'

type Icon = keyof typeof Ionicons.glyphMap

/** A literal glyph per known service field; any other filterable field gets the generic check. */
const SERVICE_ICON: Record<string, Icon> = {
  bloodPressure: 'pulse',
  bloodSugar: 'water',
  insurance: 'shield-checkmark',
  labTests: 'flask',
}

/** Service filters from the category's own definitions, plus the three shared columns. */
function serviceChecks(defs: AttributeDefinition[]): ServiceCheck[] {
  const boolKeys = new Set(defs.filter((d) => d.type === 'BOOL').map((d) => d.key))
  const fields = attributeFilterChips(defs).map(
    (c): ServiceCheck => ({
      id: c.id,
      label: c.label,
      icon: boolKeys.has(c.key) ? (SERVICE_ICON[c.key] ?? 'checkmark-circle-outline') : 'options-outline',
      attr: { key: c.key, value: c.value },
    }),
  )
  return [
    { id: 'openNow', label: 'فاتحة دلوقتي', icon: 'flash-outline', flag: 'openNow' },
    { id: 'open24h', label: '24 ساعة', icon: 'moon-outline', flag: 'open24h' },
    { id: 'delivery', label: 'بيوصّل', icon: 'bicycle-outline', flag: 'delivery' },
    ...fields,
  ]
}

/**
 * "محتاج دوا؟": speed and calm. It follows the user's light or dark scheme.
 * The first thing is the answer (an open pharmacy, its distance the biggest
 * thing on the screen when we know where the user is, one wide call button),
 * then the service checks, then a dense text-only list. Only "call to ask":
 * no stock, no prices, no medicine sales.
 */
export function PharmacyWorld({ category, openNowParam }: WorldListProps) {
  const styles = useThemedStyles(makeStyles)
  const area = useArea()
  const tint = useTint(category.colorKey)
  const count = useCategoryCount(category.slug)
  const night = isNightInCairo()
  // The list shows every pharmacy, open first; "فاتحة دلوقتي" starts on only from the night card's link.
  const filters = useWorldFilters({ openNowParam, openNowDefault: false })
  const { flags, attrs, toggleFlag, toggleAttr, clear, anyFilter } = filters
  const list = useWorldList(category, filters)
  const { query, items, pages, usedLocation, total } = list
  const checks = useMemo(() => serviceChecks(category.attributes), [category])
  // The answer comes from the first page only, and night ordering is per page,
  // so loading page 2 never swaps the place whose call button is on screen.
  const answer = useMemo(() => pickAnswer(pages[0] ?? [], night), [pages, night])
  const rows = useMemo(
    () => pages.flatMap((page) => orderForNight(page, night)).filter((p) => p.id !== answer?.place.id),
    [pages, night, answer],
  )
  const collecting = isCollecting({ count, pending: query.isPending, loaded: items.length })

  const selected = (c: ServiceCheck) =>
    c.flag ? flags[c.flag] : c.attr ? attrs[c.attr.key] === c.attr.value : false
  const toggle = (c: ServiceCheck) => {
    if (c.flag) toggleFlag(c.flag)
    else if (c.attr) toggleAttr(c.attr)
  }
  const kicker = answer
    ? answerKicker(
        { state: answer.state, is24h: answer.place.isOpen24Hours },
        { night, usedLocation, filtered: anyFilter },
      )
    : ''

  const header = (
    <View style={styles.header}>
      <WorldTopBar solid />
      <View style={styles.pad}>
        <View accessible accessibilityRole="header" accessibilityLabel={night ? 'صيدلية فاتحة دلوقتي' : 'محتاج دوا؟'}>
          <Text variant="display">{night ? 'صيدلية فاتحة' : 'محتاج دوا؟'}</Text>
          {night ? (
            <Text variant="display" style={{ color: tint.fg }}>
              دلوقتي
            </Text>
          ) : null}
        </View>
        {area.data ? (
          <Text variant="body" color="ink2">
            {`في ${area.data.nameAr}`}
          </Text>
        ) : null}
      </View>

      {collecting ? null : query.isPending ? (
        <View testID="pharmacy-answer-skeleton" style={styles.skeletonPanel} />
      ) : answer ? (
        <AnswerPanel
          place={answer.place}
          kicker={kicker}
          isOpen={answer.state === 'open'}
          usedLocation={usedLocation}
          tint={tint}
        />
      ) : null}

      {collecting ? null : (
        <View style={styles.pad}>
          <Text variant="sectionHeading" accessibilityRole="header" style={styles.sectionTitle}>
            إيه اللي محتاجه؟
          </Text>
          <ServiceChecks checks={checks} selected={selected} onToggle={toggle} tint={tint} />
        </View>
      )}

      {collecting || rows.length === 0 ? null : (
        <View style={[styles.pad, styles.listHead]}>
          <Text variant="sectionHeading" accessibilityRole="header">
            كل الصيدليات
          </Text>
          {total > 0 ? (
            <Text variant="caption" color="ink2">
              {placesCount(total)}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  )

  return (
    <WorldFlatList
      category={category}
      tint={tint}
      list={list}
      data={rows}
      header={header}
      collecting={collecting}
      anyFilter={anyFilter}
      onClear={clear}
      hideEmpty={!!answer}
      renderItem={(p, i) => (
        <View>
          {i > 0 ? <View style={styles.rule} /> : null}
          <PlaceRow place={p} tint={tint} />
        </View>
      )}
      empty={{
        title: 'مفيش صيدليات مطابقة',
        helper: 'جرّب تدوّر باسم الصيدلية.',
        helperFiltered: 'جرّب تشيل فلتر علشان تشوف صيدليات أكتر.',
      }}
    />
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    pad: { paddingHorizontal: space.lg },
    header: { gap: space.xl, paddingTop: space.sm, paddingBottom: space.md },
    rule: { height: 1, marginHorizontal: space.lg, backgroundColor: t.colors.separator },
    sectionTitle: { marginBottom: space.md },
    listHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
    skeletonPanel: { height: 280, borderRadius: radius.xl, backgroundColor: t.colors.surface2, marginHorizontal: space.lg },
  })
