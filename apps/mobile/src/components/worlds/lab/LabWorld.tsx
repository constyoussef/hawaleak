
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { AttributeDefinition, PublicPlace } from '@hawaleak/types'
import { useLocale } from '@hawaleak/i18n'
import { Chip, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { useArea } from '@/hooks/useArea'
import { useCategories } from '@/hooks/useCategories'
import { definitionsFor, placeCategory } from '@/lib/categories'
import { cairoTimeLabel, displayName, formatDistance, statusHeadline } from '@/lib/format'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import type { WorldListProps } from '../world'
import { CallButton } from '../shared/CallButton'
import { isCollecting, useCategoryCount } from '../shared/Collecting'
import { statusColor } from '../shared/StatusText'
import { filterDefinition, trueLabels } from '../shared/facts'
import { useTint, type Tint } from '../shared/tint'
import { useWorldFilters, useWorldList } from '../shared/useWorldFilters'
import { WorldFlatList } from '../shared/WorldFlatList'
import { WorldTopBar } from '../shared/WorldTopBar'
import { useWorldsStrings } from '@/i18n/worlds'

/** The yes/no facts a lab row shows when true (labels come from the definitions). */
const ROW_FACTS = ['homeVisit', 'insurance', 'resultsOnline']

/**
 * "Need a lab test?": precise and trustworthy. First the question people ask
 * first (a home visit or going to the lab), then the test groups as a clean
 * request sheet with tick lines, then labs as rows led by "open until". No
 * medical claims, prices or preparation advice: only "ask the lab".
 */
export function LabWorld({ category, openNowParam }: WorldListProps) {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const area = useArea()
  const { locale } = useLocale()
  const t = useWorldsStrings()
  const tint = useTint(category.colorKey)
  const count = useCategoryCount(category.slug)
  const filters = useWorldFilters({ openNowParam, openNowDefault: false })
  const { flags, attrs, toggleFlag, setAttr, clear, anyFilter } = filters
  const list = useWorldList(category, filters)
  const collecting = isCollecting({ count, pending: list.query.isPending, loaded: list.items.length })
  // "Visit the lab" is every lab (the API has no "not a home visit" filter); only the home visit narrows the list.
  const [mode, setMode] = useState<'home' | 'visit' | null>(null)
  const pick = (m: 'home' | 'visit' | null) => {
    setMode(m)
    setAttr('homeVisit', m === 'home' ? 'true' : null)
  }
  const home = filterDefinition(category.attributes, 'homeVisit')
  const tests = filterDefinition(category.attributes, 'tests')
  const callable = list.items.find((p) => p.phone && p.openStatus?.openNow) ?? list.items.find((p) => p.phone)
  const areaName = area.data ? (locale === 'en' ? area.data.nameEn || area.data.nameAr : area.data.nameAr) : null

  const header = (
    <View style={styles.header}>
      <WorldTopBar solid />
      <View style={styles.pad}>
        <View accessible accessibilityRole="header" accessibilityLabel={t.lab.headerA11y}>
          <Text variant="display">{t.lab.headline}</Text>
        </View>
        {areaName ? (
          <Text variant="body" color="ink2">{t.common.inArea({ area: areaName })}</Text>
        ) : null}
      </View>

      {collecting ? null : (
        <>
          {home ? (
            <View style={[styles.pad, styles.choices]}>
              <Choice
                icon="home"
                label={locale === 'en' ? home.labelEn || home.labelAr : home.labelAr}
                on={mode === 'home'}
                tint={tint}
                onPress={() => pick(mode === 'home' ? null : 'home')}
              />
              <Choice
                icon="walk"
                label={t.lab.visitLab}
                on={mode === 'visit'}
                tint={tint}
                onPress={() => pick(mode === 'visit' ? null : 'visit')}
              />
            </View>
          ) : null}

          {tests && tests.options.length > 0 ? (
            <View style={styles.pad}>
              <RequestSheet
                def={tests}
                value={attrs.tests ?? null}
                tint={tint}
                onChange={(v) => setAttr('tests', v)}
              />
            </View>
          ) : null}

          <View style={[styles.pad, styles.note]}>
            <Ionicons name="information-circle-outline" size={22} color={tint.fg} />
            <View style={styles.flex}>
              <Text variant="bodySmall" color="ink2">
                {t.lab.askPrepNote}
              </Text>
              {callable ? (
                <Text variant="label" numberOfLines={1}>
                  {displayName(callable)}
                </Text>
              ) : null}
            </View>
            {callable?.phone ? (
              <CallButton
                phone={callable.phone}
                placeId={callable.id}
                name={displayName(callable)}
                tint={tint}
              />
            ) : null}
          </View>

          <View style={[styles.pad, styles.listHead]}>
            <Text variant="sectionHeading" accessibilityRole="header" style={styles.flex}>
              {t.lab.labsHeading}
            </Text>
            <Chip label={t.common.openNow} selected={flags.openNow} onPress={() => toggleFlag('openNow')} />
          </View>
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
      onClear={() => {
        clear()
        setMode(null)
      }}
      renderItem={(p, i) => (
        <View>
          {i > 0 ? <View style={styles.rule} /> : null}
          <LabRow place={p} tint={tint} />
        </View>
      )}
      empty={{
        title: t.lab.emptyTitle,
        helper: t.lab.emptyHelper,
        helperFiltered: t.lab.emptyFilteredHelper,
      }}
    />
  )
}

function Choice({
  icon,
  label,
  on,
  tint,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap
  label: string
  on: boolean
  tint: Tint
  onPress: () => void
}) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      {...handlers}
      style={[
        styles.choice,
        on ? { backgroundColor: tint.solid, borderColor: tint.solid } : { backgroundColor: colors.surface, borderColor: colors.separator },
        animatedStyle,
      ]}
    >
      <Ionicons name={icon} size={34} color={on ? tint.onSolid : tint.fg} />
      <Text variant="headline" numberOfLines={2} style={on ? { color: tint.onSolid } : undefined}>
        {label}
      </Text>
    </AnimatedPressable>
  )
}

/** The test groups as a request sheet: one ruled line per group with a tick box, like the form you hand the lab. */
function RequestSheet({
  def,
  value,
  tint,
  onChange,
}: {
  def: AttributeDefinition
  value: string | null
  tint: Tint
  onChange: (v: string | null) => void
}) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  return (
    <View style={[styles.sheet, { borderColor: colors.separator, backgroundColor: colors.surface }]}>
      <View style={[styles.sheetHead, { borderBottomColor: tint.fg }]}>
        <Text variant="label" accessibilityRole="header">
          {def.labelAr}
        </Text>
      </View>
      {def.options.map((o, i) => {
        const on = value === o.value
        return (
          <AnimatedRule key={o.value} first={i === 0}>
            <AnimatedPressable
              accessibilityRole="checkbox"
              accessibilityLabel={o.labelAr}
              accessibilityState={{ checked: on }}
              onPress={() => onChange(on ? null : o.value)}
              style={styles.sheetRow}
            >
              <View style={[styles.tick, on ? { backgroundColor: tint.solid, borderColor: tint.solid } : { borderColor: colors.ink3 }]}>
                {on ? <Ionicons name="checkmark" size={16} color={tint.onSolid} /> : null}
              </View>
              <Text variant="body" style={styles.flex}>
                {o.labelAr}
              </Text>
            </AnimatedPressable>
          </AnimatedRule>
        )
      })}
    </View>
  )
}

function AnimatedRule({ first, children }: { first: boolean; children: React.ReactNode }) {
  const styles = useThemedStyles(makeStyles)
  return <View style={first ? undefined : styles.dotted}>{children}</View>
}

/** A lab: "open until" leads, then the name, then the facts that matter (home visit, insurance, results). */
function LabRow({ place, tint }: { place: PublicPlace; tint: Tint }) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const router = useRouter()
  const t = useWorldsStrings()
  const defs = definitionsFor(useCategories(), placeCategory(place).id)
  const { headline, tone } = statusHeadline(place.openStatus)
  const toneColor = statusColor(tone)
  const name = displayName(place)
  const closesAt = place.openStatus?.openNow && place.openStatus.closesAt ? place.openStatus.closesAt : null
  const open = place.openStatus?.openNow === true
  const facts = trueLabels(place, defs, ROW_FACTS)
  const distance = place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null
  const lead = open
    ? closesAt
      ? t.lab.untilTime({ time: cairoTimeLabel(new Date(closesAt)).replace(':00', '') })
      : t.lab.open24Hours
    : headline
  return (
    <View style={styles.row}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={[name, headline, facts.map((f) => f.label).join(t.common.commaSeparator)].filter(Boolean).join(t.common.commaSeparator)}
        onPress={() => router.push(`/place/${place.id}`)}
        style={styles.rowBody}
      >
        <View style={[styles.until, { borderColor: open ? colors[toneColor] : colors.separator }]}>
          <Text variant="label" dense numberOfLines={2} color={toneColor} style={styles.untilText}>
            {lead}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="headline" numberOfLines={2}>
            {name}
          </Text>
          {facts.length > 0 ? (
            <View style={styles.facts}>
              {facts.map((f) => (
                <View key={f.key} style={styles.fact}>
                  <Ionicons name="checkmark-circle" size={14} color={tint.fg} />
                  <Text variant="caption" color="ink2">
                    {f.label}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {distance ? (
            <Text variant="caption" color="ink2">
              {distance}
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
    header: { gap: space.xl, paddingTop: space.sm, paddingBottom: space.md },
    choices: { flexDirection: 'row', gap: space.md },
    choice: {
      flex: 1,
      minHeight: 124,
      justifyContent: 'space-between',
      padding: space.lg,
      borderRadius: radius.xl,
      borderWidth: 1,
    },
    sheet: { borderRadius: radius.md, borderWidth: 1, overflow: 'hidden' },
    sheetHead: { paddingHorizontal: space.lg, paddingVertical: space.md, borderBottomWidth: 2 },
    sheetRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.lg },
    dotted: { borderTopWidth: 1, borderTopColor: t.colors.separator },
    tick: { width: 24, height: 24, borderRadius: radius.xs, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
    note: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    listHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    rule: { height: 1, marginHorizontal: space.lg, backgroundColor: t.colors.separator },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 88, padding: space.lg },
    rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
    until: { width: 72, minHeight: 56, borderWidth: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', padding: space.xs },
    untilText: { textAlign: 'center' },
    facts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xs },
    fact: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  })

