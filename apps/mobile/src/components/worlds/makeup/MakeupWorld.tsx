import { useState } from 'react'
import { Image, ScrollView, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { AttributeDefinition, PublicPlace } from '@hawaleak/types'
import { useLocale } from '@hawaleak/i18n'
import { Chip, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { useArea } from '@/hooks/useArea'
import { useCategories } from '@/hooks/useCategories'
import { definitionsFor, placeCategory } from '@/lib/categories'
import { displayName, formatDistance, statusHeadline } from '@/lib/format'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import type { WorldListProps } from '../world'
import { CallButton } from '../shared/CallButton'
import { isCollecting, useCategoryCount } from '../shared/Collecting'
import { chosenLabels, filterDefinition, trueLabels } from '../shared/facts'
import { statusColor } from '../shared/StatusText'
import { useAccentTint, type Tint } from '../shared/tint'
import { makeupAccent } from './accent'
import { useWorldFilters, useWorldList } from '../shared/useWorldFilters'
import { WorldFlatList } from '../shared/WorldFlatList'
import { WorldTopBar } from '../shared/WorldTopBar'
import { useWorldsStrings } from '@/i18n/worlds'

/** The badges a boutique shows when true. */
const BADGES = ['artist', 'tryOn']
/** Swatch widths and strengths of the strip: varied on purpose, like a palette laid out. */
const SWATCHES = [
  { w: 44, o: 1 },
  { w: 28, o: 0.7 },
  { w: 60, o: 0.45 },
  { w: 34, o: 0.85 },
  { w: 22, o: 0.3 },
  { w: 48, o: 0.6 },
]

/**
 * "Ready to treat yourself?": a boutique. Rose (the world's own tint), a swatch
 * strip, products as soft pills, and large soft cards, one to a row, with the
 * badges for a makeup artist and for trying before you buy. A place without a
 * photo gets a swatch panel instead of an empty grey box.
 */
export function MakeupWorld({ category, openNowParam }: WorldListProps) {
  const styles = useThemedStyles(makeStyles)
  const area = useArea()
  const { locale } = useLocale()
  const t = useWorldsStrings()
  const tint = useAccentTint(makeupAccent)
  const count = useCategoryCount(category.slug)
  const filters = useWorldFilters({ openNowParam, openNowDefault: false })
  const { flags, attrs, toggleFlag, setAttr, clear, anyFilter } = filters
  const list = useWorldList(category, filters)
  const collecting = isCollecting({ count, pending: list.query.isPending, loaded: list.items.length })
  const products = filterDefinition(category.attributes, 'products')
  const badges = BADGES.map((k) => filterDefinition(category.attributes, k)).filter(
    (d): d is AttributeDefinition => !!d && d.filterable,
  )
  const areaName = area.data ? (locale === 'en' ? area.data.nameEn || area.data.nameAr : area.data.nameAr) : null

  const header = (
    <View style={styles.header}>
      <WorldTopBar solid />
      <View style={styles.pad}>
        <View accessible accessibilityRole="header" accessibilityLabel={t.makeup.headerA11y}>
          <Text variant="display">{t.makeup.headlineLine1}</Text>
          <Text variant="display" style={{ color: tint.fg }}>
            {t.makeup.headlineLine2}
          </Text>
        </View>
        {areaName ? (
          <Text variant="body" color="ink2">{t.common.inArea({ area: areaName })}</Text>
        ) : null}
        <SwatchStrip tint={tint} />
      </View>
      {collecting ? null : (
        <>
          {products && products.options.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
              {products.options.map((o) => (
                <Pill
                  key={o.value}
                  label={locale === 'en' ? o.labelEn || o.labelAr : o.labelAr}
                  on={attrs.products === o.value}
                  tint={tint}
                  onPress={() => setAttr('products', attrs.products === o.value ? null : o.value)}
                />
              ))}
            </ScrollView>
          ) : null}
          <View style={[styles.pad, styles.badgeRow]}>
            {badges.map((d) => (
              <Chip
                key={d.key}
                label={locale === 'en' ? d.labelEn || d.labelAr : d.labelAr}
                icon={d.key === 'artist' ? 'brush-outline' : 'sparkles-outline'}
                selected={attrs[d.key] === 'true'}
                onPress={() => setAttr(d.key, attrs[d.key] === 'true' ? null : 'true')}
              />
            ))}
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
      onClear={clear}
      skeleton="cards"
      renderItem={(p) => <BoutiqueCard place={p} tint={tint} />}
      empty={{
        title: t.makeup.emptyTitle,
        helper: t.makeup.emptyHelper,
        helperFiltered: t.makeup.emptyFilteredHelper,
      }}
    />
  )
}

/** The world's motif: a palette laid out in soft swatches of the tint. Decorative. */
function SwatchStrip({ tint }: { tint: Tint }) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.strip}
    >
      {SWATCHES.map((s, i) => (
        <View key={i} style={[styles.swatch, { width: s.w, backgroundColor: tint.fg, opacity: s.o }]} />
      ))}
    </View>
  )
}

function Pill({ label, on, tint, onPress }: { label: string; on: boolean; tint: Tint; onPress: () => void }) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      {...handlers}
      style={[
        styles.pill,
        on ? { backgroundColor: tint.solid } : { backgroundColor: tint.soft },
        animatedStyle,
      ]}
    >
      {on ? <Ionicons name="checkmark" size={18} color={tint.onSolid} /> : null}
      <Text variant="label" style={{ color: on ? tint.onSolid : colors.ink }}>
        {label}
      </Text>
    </AnimatedPressable>
  )
}

function BoutiqueCard({ place, tint }: { place: PublicPlace; tint: Tint }) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const router = useRouter()
  const { handlers, animatedStyle } = useAnimatedPress()
  const [failed, setFailed] = useState(false)
  const defs = definitionsFor(useCategories(), placeCategory(place).id)
  const name = displayName(place)
  const photo = !!place.coverImage && !failed
  const closed = place.openStatus?.openNow === false
  const t = useWorldsStrings()
  const badges = trueLabels(place, defs, BADGES)
  const sells = chosenLabels(place, defs, 'products').slice(0, 3)
  const distance = place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null
  const { headline, caption, tone } = statusHeadline(place.openStatus)
  return (
    <View style={styles.card}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={[name, headline, caption, badges.map((b) => b.label).join(t.common.commaSeparator)].filter(Boolean).join(t.common.commaSeparator)}
        onPress={() => router.push(`/place/${place.id}`)}
        {...handlers}
        style={[styles.cardBody, animatedStyle]}
      >
        <View style={[styles.photo, { backgroundColor: tint.soft }]}>
          {photo ? (
            <Image
              source={{ uri: place.coverImage! }}
              resizeMode="cover"
              onError={() => setFailed(true)}
              style={[styles.fill, closed && styles.photoClosed]}
            />
          ) : (
            <View testID="boutique-fallback" style={styles.fallback}>
              <SwatchStrip tint={tint} />
            </View>
          )}
          {badges.length > 0 ? (
            <View style={styles.badges}>
              {badges.map((b) => (
                <View key={b.key} style={[styles.badge, { backgroundColor: colors.surface }]}>
                  <Ionicons name={b.key === 'artist' ? 'brush' : 'sparkles'} size={14} color={tint.fg} />
                  <Text variant="micro" dense>
                    {b.label}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
        <View style={styles.text}>
          <Text variant="heading" numberOfLines={2}>
            {name}
          </Text>
          {sells.length > 0 ? (
            <Text variant="bodySmall" color="ink2" numberOfLines={1}>
              {sells.join(' · ')}
            </Text>
          ) : null}
          <Text variant="caption" color={statusColor(tone)}>
            {[headline, caption, distance].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </AnimatedPressable>
      {place.phone ? (
        <CallButton phone={place.phone} placeId={place.id} name={name} tint={tint} style={styles.call} />
      ) : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    pad: { paddingHorizontal: space.lg },
    fill: { width: '100%', height: '100%' },
    header: { gap: space.lg, paddingTop: space.sm, paddingBottom: space.lg },
    strip: { flexDirection: 'row', gap: space.xs, marginTop: space.md },
    swatch: { height: 16, borderRadius: radius.pill },
    pills: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.lg },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs,
      minHeight: 48,
      paddingHorizontal: space.xl,
      borderRadius: radius.pill,
    },
    badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    card: { marginHorizontal: space.lg, marginBottom: space.xl },
    cardBody: { gap: space.md },
    photo: { aspectRatio: 4 / 3, borderRadius: radius.xl, overflow: 'hidden' },
    photoClosed: { opacity: 0.55 },
    fallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    badges: { position: 'absolute', start: space.md, bottom: space.md, flexDirection: 'row', gap: space.sm },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs,
      minHeight: 28,
      paddingHorizontal: space.md,
      borderRadius: radius.pill,
    },
    text: { gap: space.xs, paddingEnd: 44 + space.md },
    call: { position: 'absolute', end: 0, bottom: 0 },
  })
