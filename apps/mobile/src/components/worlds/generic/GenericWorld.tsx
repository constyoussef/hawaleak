import { useMemo, useState } from 'react'
import { FlatList, Image, ScrollView, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Stack, useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { useLocale } from '@hawaleak/i18n'
import {
  ArcRefresh,
  ArcRefreshIndicator,
  CategoryIcon,
  Chip,
  isIconName,
  Numeral,
  SkeletonRow,
  StatusPill,
  Text,
} from '@/components/ui'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { placesCount } from '@/lib/plurals'
import { attributeFilterChips } from '@/lib/categories'
import { displayName, distanceParts, formatDistance, statusHeadline } from '@/lib/format'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import type { WorldListProps } from '../world'
import { CallButton } from '../shared/CallButton'
import { isCollecting, useCategoryCount } from '../shared/Collecting'
import { Glass } from '../shared/Glass'
import { ListEmpty, PagingFooter } from '../shared/ListParts'
import { PlaceRow } from '../shared/PlaceRow'
import { useTint, type Tint } from '../shared/tint'
import { useWorldFilters, useWorldList } from '../shared/useWorldFilters'
import { WorldTopBar } from '../shared/WorldTopBar'
import { WorldFlatList } from '../shared/WorldFlatList'
import { useArea } from '@/hooks/useArea'
import { useWorldsStrings } from '@/i18n/worlds'

/** Size of the big glyph that bleeds off the hero's corner. */
const HERO_GLYPH = 150

/**
 * The world of any category that has none of its own (labs, supermarkets,
 * and whatever the admin adds next). Everything comes from the category row:
 * the name is the headline, its colour the hero, its icon the big glyph, its
 * filterable fields the chips. Places with a photo are large cards; places
 * without one are compact rows led by the glyph, so the list has rhythm
 * instead of one repeated box.
 */
export function GenericWorld({ category, openNowParam }: WorldListProps) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const router = useRouter()
  const area = useArea()
  const { locale } = useLocale()
  const t = useWorldsStrings()
  const tint = useTint(category.colorKey)
  const count = useCategoryCount(category.slug)
  const filters = useWorldFilters({ openNowParam })
  const { flags, attrs, toggleFlag, toggleAttr, clear, anyFilter } = filters
  const list = useWorldList(category, filters)
  const { query, items, usedLocation, total } = list
  const chips = useMemo(() => attributeFilterChips(category.attributes), [category])
  const collecting = isCollecting({ count, pending: query.isPending, loaded: items.length })
  const glyph = isIconName(category.icon) ? category.icon : 'ellipse-outline'
  const categoryLabel = locale === 'en' ? category.pluralEn || category.pluralAr : category.pluralAr
  const areaName = area.data ? (locale === 'en' ? area.data.nameEn || area.data.nameAr : area.data.nameAr) : null

  const header = (
    <View style={styles.header}>
      <WorldTopBar solid />
      <View style={[styles.hero, { backgroundColor: tint.soft }]}>
        <Ionicons
          name={glyph}
          size={HERO_GLYPH}
          color={tint.fg}
          style={styles.heroGlyph}
        />
        <View accessible accessibilityRole="header" accessibilityLabel={categoryLabel}>
          {areaName ? (
            <Text variant="label" color="ink2">
              {t.common.inArea({ area: areaName })}
            </Text>
          ) : null}
          <Text variant="display">{categoryLabel}</Text>
        </View>
        {!query.isPending && total > 0 ? (
          <Text variant="heading">{placesCount(total)}</Text>
        ) : null}
      </View>
      {collecting ? null : (
        <>
          <Glass
            solid
            radius={radius.pill}
            accessibilityRole="search"
            accessibilityLabel={t.generic.searchInCategory({ category: categoryLabel })}
            onPress={() => router.push('/search')}
            style={styles.search}
          >
            <Ionicons name="search" size={22} color={colors.ink2} />
            <Text variant="body" color="ink2" numberOfLines={1} style={styles.flex}>
              {t.generic.searchInCategory({ category: categoryLabel })}
            </Text>
          </Glass>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipsScroll}
            contentContainerStyle={styles.chips}
          >
            <Chip label={t.common.openNow} selected={flags.openNow} onPress={() => toggleFlag('openNow')} />
            {chips.map((chip) => (
              <Chip
                key={chip.id}
                label={chip.label}
                selected={attrs[chip.key] === chip.value}
                onPress={() => toggleAttr(chip)}
              />
            ))}
          </ScrollView>
          {!usedLocation && items.length > 0 ? (
            <View style={styles.note}>
              <Ionicons name="location-outline" size={14} color={colors.ink2} />
              <Text variant="caption" color="ink2">
                {t.common.enableLocationToSort}
              </Text>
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
      data={items}
      header={header}
      collecting={collecting}
      anyFilter={anyFilter}
      onClear={clear}
      renderItem={(item, index) => (
        <GenericPlace
          place={item}
          tint={tint}
          icon={category.icon}
          colorKey={category.colorKey}
          lastOfRun={items[index + 1] === undefined || !!items[index + 1].coverImage}
        />
      )}
      empty={{
        title: t.generic.emptyTitle({ category: categoryLabel }),
        helper: t.generic.emptyHelper,
        helperFiltered: t.generic.emptyFilteredHelper,
      }}
    />
  )
}

/** A place with a photo is a large card; without one (or when the photo fails) a compact row led by the category glyph. */
function GenericPlace({
  place,
  tint,
  icon,
  colorKey,
  lastOfRun,
}: {
  place: PublicPlace
  tint: Tint
  icon: string
  colorKey: string
  lastOfRun: boolean
}) {
  const styles = useThemedStyles(makeStyles)
  const [failed, setFailed] = useState(false)
  if (place.coverImage && !failed) {
    return <PhotoPlace place={place} tint={tint} onError={() => setFailed(true)} />
  }
  return (
    <View>
      <PlaceRow place={place} tint={tint} leading={<CategoryIcon icon={icon} colorKey={colorKey} size={36} />} />
      {lastOfRun ? null : <View style={styles.rule} />}
    </View>
  )
}

function PhotoPlace({ place, tint, onError }: { place: PublicPlace; tint: Tint; onError: () => void }) {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const t = useWorldsStrings()
  const { handlers, animatedStyle } = useAnimatedPress()
  const name = displayName(place)
  const closed = place.openStatus?.openNow === false
  const distance = place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null
  const parts = place.distanceKm !== undefined ? distanceParts(place.distanceKm) : null
  const { headline, caption } = statusHeadline(place.openStatus)
  return (
    <View style={styles.card}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={[name, headline, caption].filter(Boolean).join(t.common.commaSeparator)}
        onPress={() => router.push(`/place/${place.id}`)}
        {...handlers}
        style={[styles.cardBody, animatedStyle]}
      >
        <View style={styles.photo}>
          <Image
            source={{ uri: place.coverImage! }}
            resizeMode="cover"
            onError={onError}
            style={[styles.fill, closed && styles.photoClosed]}
          />
        </View>
        <View style={styles.cardText}>
          <View style={styles.titleLine}>
            <Text variant="headline" numberOfLines={2} style={styles.flex}>
              {name}
            </Text>
            {parts ? <Numeral value={parts.value} unit={parts.unit} /> : null}
          </View>
          <StatusPill status={place.openStatus} />
        </View>
      </AnimatedPressable>
      {place.phone ? (
        <CallButton
          phone={place.phone}
          placeId={place.id}
          name={name}
          tint={tint}
          style={styles.cardCall}
        />
      ) : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    flex: { flex: 1 },
    fill: { width: '100%', height: '100%' },
    header: { gap: space.lg, paddingTop: space.sm, paddingBottom: space.md },
    hero: {
      marginHorizontal: space.lg,
      minHeight: 176,
      borderRadius: radius.xl,
      padding: space.xl,
      justifyContent: 'flex-end',
      gap: space.xs,
      overflow: 'hidden',
    },
    heroGlyph: { position: 'absolute', top: -space.lg, end: -space.xl, opacity: 0.16 },
    search: {
      marginHorizontal: space.lg,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 56,
      paddingHorizontal: space.xl,
    },
    chipsScroll: { flexGrow: 0 },
    chips: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.lg },
    note: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.lg },
    list: { paddingBottom: space.giant },
    rule: { height: 1, marginStart: space.lg + 36 + space.md, marginEnd: space.lg, backgroundColor: t.colors.separator },
    card: { marginHorizontal: space.lg, marginVertical: space.md },
    cardBody: { gap: space.md },
    photo: {
      aspectRatio: 16 / 9,
      borderRadius: radius.lg,
      overflow: 'hidden',
      backgroundColor: t.colors.surface2,
    },
    photoClosed: { opacity: 0.5 },
    cardText: { gap: space.xs, paddingEnd: 44 + space.md },
    titleLine: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
    cardCall: { position: 'absolute', end: 0, bottom: 0 },
  })
