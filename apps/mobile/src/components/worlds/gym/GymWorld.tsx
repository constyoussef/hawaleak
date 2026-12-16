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
import { displayName, distanceParts, statusHeadline } from '@/lib/format'
import { haptics } from '@/lib/haptics'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import type { WorldListProps } from '../world'
import { CallButton } from '../shared/CallButton'
import { isCollecting, useCategoryCount } from '../shared/Collecting'
import { filterDefinition, optionLabel, trueLabels } from '../shared/facts'
import { statusColor } from '../shared/StatusText'
import { tintFrom, type Tint } from '../shared/tint'
import { useWorldFilters, useWorldList } from '../shared/useWorldFilters'
import { WorldFlatList } from '../shared/WorldFlatList'
import { WorldTopBar } from '../shared/WorldTopBar'
import { useWorldsStrings } from '@/i18n/worlds'
import { GymScreen } from './GymScreen'

type Icon = keyof typeof Ionicons.glyphMap

/** A literal glyph per known activity; any option the admin adds later gets the barbell. */
const ACTIVITY_ICON: Record<string, Icon> = {
  cardio: 'heart',
  weightlifting: 'barbell',
  crossfit: 'flash',
  yoga: 'body',
  pilates: 'body',
  zumba: 'musical-notes',
  swimming: 'water',
  martialArts: 'hand-right',
  boxing: 'fitness',
  spinning: 'bicycle',
}

/** Facilities shown as icons on a card, only the true ones. */
export const FACILITIES: { key: string; icon: Icon }[] = [
  { key: 'pool', icon: 'water' },
  { key: 'sauna', icon: 'flame' },
  { key: 'personalTrainer', icon: 'person' },
  { key: 'lockers', icon: 'lock-closed' },
  { key: 'parking', icon: 'car' },
  { key: 'cafeteria', icon: 'cafe' },
]

/** The gym-type option that means women only (matched by the admin's own value). */
const LADIES = 'ladies'

/**
 * "Ready to work out?": bold. Always dark, in its own olive-lime theme: poster type,
 * flat blocks with square corners, no photos and no glass. The activity grid
 * comes from `activities`, "ladies only" is a full-width block you cannot
 * miss, and each gym is a block led by the monthly price band with a row of
 * the facilities it really has.
 */
export function GymWorld(props: WorldListProps) {
  return (
    <GymScreen>
      <GymList {...props} />
    </GymScreen>
  )
}

function GymList({ category, openNowParam }: WorldListProps) {
  const styles = useThemedStyles(makeStyles)
  const area = useArea()
  const { locale } = useLocale()
  const t = useWorldsStrings()
  const tint = useGymTint()
  const count = useCategoryCount(category.slug)
  const filters = useWorldFilters({ openNowParam, openNowDefault: false })
  const { flags, attrs, toggleFlag, setAttr, clear, anyFilter } = filters
  const list = useWorldList(category, filters)
  const collecting = isCollecting({ count, pending: list.query.isPending, loaded: list.items.length })
  const activities = filterDefinition(category.attributes, 'activities')
  const type = filterDefinition(category.attributes, 'gymType')
  const ladies = type?.options.find((o) => o.value === LADIES)
  const areaName = area.data ? (locale === 'en' ? area.data.nameEn || area.data.nameAr : area.data.nameAr) : null

  const header = (
    <View style={styles.header}>
      <WorldTopBar solid />
      <View style={styles.pad}>
        <View accessible accessibilityRole="header" accessibilityLabel={t.gym.headerA11y}>
          <Text variant="poster">{t.gym.headlineLine1}</Text>
          <Text variant="poster" color="brandText">
            {t.gym.headlineLine2}
          </Text>
        </View>
        {areaName ? <Text variant="body" color="ink2">{t.common.inArea({ area: areaName })}</Text> : null}
      </View>
      {collecting ? null : (
        <>
          {ladies ? (
            <View style={styles.pad}>
              <Block
                on={attrs.gymType === ladies.value}
                icon="woman"
                label={locale === 'en' ? ladies.labelEn || ladies.labelAr : ladies.labelAr}
                tint={tint}
                onPress={() => setAttr('gymType', attrs.gymType === ladies.value ? null : ladies.value)}
              />
            </View>
          ) : null}
          {activities ? <ActivityGrid def={activities} value={attrs.activities} onChange={(v) => setAttr('activities', v)} tint={tint} /> : null}
          <View style={[styles.pad, styles.chipRow]}>
            <Chip label={t.common.openNow} selected={flags.openNow} onPress={() => toggleFlag('openNow')} />
            {type
              ? type.options
                  .filter((o) => o.value !== LADIES)
                  .map((o) => (
                    <Chip
                      key={o.value}
                      label={locale === 'en' ? o.labelEn || o.labelAr : o.labelAr}
                      selected={attrs.gymType === o.value}
                      onPress={() => setAttr('gymType', attrs.gymType === o.value ? null : o.value)}
                    />
                  ))
              : null}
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
      onClear={clear}
      renderItem={(p) => <GymCard place={p} tint={tint} />}
      empty={{
        title: t.gym.emptyTitle,
        helper: t.gym.emptyHelper,
        helperFiltered: t.gym.emptyFilteredHelper,
      }}
    />
  )
}

/** A wide, flat block: the ladies-only switch. */
function Block({ on, icon, label, tint, onPress }: { on: boolean; icon: Icon; label: string; tint: Tint; onPress: () => void }) {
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
      style={[styles.block, { backgroundColor: on ? colors.brand : colors.surface2, borderColor: on ? colors.brand : colors.separator }, animatedStyle]}
    >
      <Ionicons name={icon} size={32} color={on ? colors.onBrand : colors.brandText} />
      <Text variant="heading" style={[styles.flex, { color: on ? colors.onBrand : colors.ink }]}>
        {label}
      </Text>
      <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={on ? colors.onBrand : colors.ink3} />
    </AnimatedPressable>
  )
}

function ActivityGrid({
  def,
  value,
  onChange,
  tint,
}: {
  def: AttributeDefinition
  value: string | undefined
  onChange: (v: string | null) => void
  tint: Tint
}) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.pad}>
      <Text variant="sectionHeading" accessibilityRole="header" style={styles.sectionTitle}>
        {def.labelAr}
      </Text>
      <View style={styles.grid}>
        {def.options.map((o) => (
          <Activity
            key={o.value}
            label={o.labelAr}
            icon={ACTIVITY_ICON[o.value] ?? 'barbell'}
            on={value === o.value}
            onPress={() => onChange(value === o.value ? null : o.value)}
            tint={tint}
          />
        ))}
      </View>
    </View>
  )
}

function Activity({ label, icon, on, onPress }: { label: string; icon: Icon; on: boolean; onPress: () => void; tint: Tint }) {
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
      style={[styles.activity, { backgroundColor: on ? colors.brand : colors.surface2 }, animatedStyle]}
    >
      <Ionicons name={icon} size={28} color={on ? colors.onBrand : colors.brandText} />
      <Text variant="label" dense numberOfLines={2} style={{ color: on ? colors.onBrand : colors.ink }}>
        {label}
      </Text>
    </AnimatedPressable>
  )
}

function GymCard({ place, tint }: { place: PublicPlace; tint: Tint }) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const router = useRouter()
  const t = useWorldsStrings()
  const { handlers, animatedStyle } = useAnimatedPress()
  const defs = definitionsFor(useCategories(), placeCategory(place).id)
  const name = displayName(place)
  const price = optionLabel(place, defs, 'monthlyPrice')
  const type = optionLabel(place, defs, 'gymType')
  const present = trueLabels(place, defs, FACILITIES.map((f) => f.key))
  const dist = place.distanceKm !== undefined ? distanceParts(place.distanceKm) : null
  const { headline, caption, tone } = statusHeadline(place.openStatus)
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={[name, type, price ? t.gym.subscriptionA11y({ price }) : null, ...present.map((f) => f.label), headline, caption]
          .filter(Boolean)
          .join(t.common.commaSeparator)}
        onPress={() => router.push(`/place/${place.id}?from=gym`)}
        {...handlers}
        style={[styles.cardBody, animatedStyle]}
      >
        <View style={styles.cardTop}>
          <Text variant="sectionHeading" numberOfLines={2} style={styles.flex}>
            {name}
          </Text>
          {dist ? <Text variant="numeral">{`⁦${dist.value}⁩ ${dist.unit}`}</Text> : null}
        </View>
        {price ? (
          <View style={[styles.slab, { backgroundColor: colors.brand }]}>
            <Text variant="micro" style={{ color: colors.onBrand }}>
              {t.gym.monthlyPriceLabel}
            </Text>
            <Text variant="heading" style={{ color: colors.onBrand }}>
              {price}
            </Text>
          </View>
        ) : null}
        {present.length > 0 ? (
          <View style={styles.facilities}>
            {FACILITIES.filter((f) => present.some((p) => p.key === f.key)).map((f) => (
              <View
                key={f.key}
                accessible
                accessibilityLabel={present.find((p) => p.key === f.key)?.label}
                style={[styles.facility, { backgroundColor: colors.surface2 }]}
              >
                <Ionicons name={f.icon} size={20} color={tint.fg} />
              </View>
            ))}
          </View>
        ) : null}
        <Text variant="caption" color={statusColor(tone)} numberOfLines={1}>
          {[type, headline, caption].filter(Boolean).join(' · ')}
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
    block: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 72, paddingHorizontal: space.lg, borderRadius: radius.xs, borderWidth: 1 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    activity: { flexBasis: '31%', flexGrow: 1, minHeight: 88, justifyContent: 'space-between', padding: space.md, borderRadius: radius.xs },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    card: { marginHorizontal: space.lg, marginBottom: space.md, borderRadius: radius.xs, borderWidth: 1, overflow: 'hidden' },
    cardBody: { gap: space.md, padding: space.lg, paddingEnd: space.lg + 44 + space.sm },
    cardTop: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
    slab: { alignSelf: 'flex-start', paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.xs },
    facilities: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    facility: { width: 36, height: 36, borderRadius: radius.xs, alignItems: 'center', justifyContent: 'center' },
    call: { position: 'absolute', end: space.md, bottom: space.md },
  })

/** The gym's tint is its theme's own action colour (the logo pink), not the category's `olive`. */
export function useGymTint(): Tint {
  const { colors, scheme } = useTheme()
  return tintFrom(colors.brand, scheme)
}
