import { useState } from 'react'
import { Image, ScrollView, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { AttributeDefinition, PublicPlace } from '@hawaleak/types'
import { Chip, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { useArea } from '@/hooks/useArea'
import { useCategories } from '@/hooks/useCategories'
import { definitionsFor, placeCategory } from '@/lib/categories'
import { displayName, distanceParts, statusHeadline } from '@/lib/format'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import type { WorldListProps } from '../world'
import { CallButton } from '../shared/CallButton'
import { isCollecting, useCategoryCount } from '../shared/Collecting'
import { filterDefinition, optionLabel, optionRank, trueLabels } from '../shared/facts'
import { statusColor } from '../shared/StatusText'
import { useTint, type Tint } from '../shared/tint'
import { useWorldFilters, useWorldList } from '../shared/useWorldFilters'
import { WorldFlatList } from '../shared/WorldFlatList'
import { WorldTopBar } from '../shared/WorldTopBar'
import { SteamMotif } from '../motifs'
import { NoiseMeter } from './NoiseMeter'

type Icon = keyof typeof Ionicons.glyphMap

/** The moods a visit can be about: yes/no fields, offered only when the admin made them filterable. */
const MOODS: { key: string; icon: Icon; line: string }[] = [
  { key: 'goodForWork', icon: 'laptop-outline', line: 'مكان هادي تركّز فيه' },
  { key: 'freeWifi', icon: 'wifi', line: 'نت من غير ما تدفع' },
  { key: 'chargingSpots', icon: 'flash-outline', line: 'شاحن جنبك' },
]

/**
 * "عايز تقعد فين؟": mood first. A few big mood choices (from the filterable
 * yes/no fields), then full-width photo cards, one to a row, each with a
 * drawn noise meter, the drink price band and sockets. Warm and unhurried;
 * a place with no photo gets a calm steam-and-cup panel, not a grey box.
 */
export function CafeWorld({ category, openNowParam }: WorldListProps) {
  const styles = useThemedStyles(makeStyles)
  const area = useArea()
  const tint = useTint(category.colorKey)
  const count = useCategoryCount(category.slug)
  const filters = useWorldFilters({ openNowParam, openNowDefault: false })
  const { flags, attrs, toggleFlag, setAttr, clear, anyFilter } = filters
  const list = useWorldList(category, filters)
  const collecting = isCollecting({ count, pending: list.query.isPending, loaded: list.items.length })
  const moods = MOODS.flatMap((m) => {
    const def = filterDefinition(category.attributes, m.key)
    return def ? [{ ...m, def }] : []
  })
  const type = filterDefinition(category.attributes, 'cafeType')

  const header = (
    <View style={styles.header}>
      <WorldTopBar solid />
      <View style={styles.pad}>
        <View accessible accessibilityRole="header" accessibilityLabel="عايز تقعد فين؟">
          <Text variant="display">عايز تقعد</Text>
          <Text variant="display" style={{ color: tint.fg }}>
            فين؟
          </Text>
        </View>
        {area.data ? <Text variant="body" color="ink2">{`في ${area.data.nameAr}`}</Text> : null}
      </View>
      {collecting ? null : (
        <>
          {moods.length > 0 ? (
            <View>
              <Text variant="sectionHeading" accessibilityRole="header" style={[styles.pad, styles.sectionTitle]}>
                مزاجك إيه؟
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.moods}>
                {moods.map((m) => (
                  <Mood
                    key={m.key}
                    icon={m.icon}
                    label={m.def.labelAr}
                    line={m.line}
                    on={attrs[m.key] === 'true'}
                    tint={tint}
                    onPress={() => setAttr(m.key, attrs[m.key] === 'true' ? null : 'true')}
                  />
                ))}
              </ScrollView>
            </View>
          ) : null}
          <View style={[styles.pad, styles.chipRow]}>
            <Chip label="فاتح دلوقتي" selected={flags.openNow} onPress={() => toggleFlag('openNow')} />
            {type
              ? type.options.map((o) => (
                  <Chip
                    key={o.value}
                    label={o.labelAr}
                    selected={attrs.cafeType === o.value}
                    onPress={() => setAttr('cafeType', attrs.cafeType === o.value ? null : o.value)}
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
      skeleton="cards"
      renderItem={(p) => <CafeCard place={p} tint={tint} />}
      empty={{
        title: 'مفيش كافيهات مطابقة',
        helper: 'جرّب تدوّر باسم الكافيه.',
        helperFiltered: 'جرّب تشيل فلتر علشان تشوف كافيهات أكتر.',
      }}
    />
  )
}

function Mood({
  icon,
  label,
  line,
  on,
  tint,
  onPress,
}: {
  icon: Icon
  label: string
  line: string
  on: boolean
  tint: Tint
  onPress: () => void
}) {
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
        styles.mood,
        on ? { backgroundColor: tint.solid } : { backgroundColor: tint.soft },
        animatedStyle,
      ]}
    >
      <Ionicons name={icon} size={72} color={on ? tint.onSolid : tint.fg} style={styles.moodGlyph} />
      <Text variant="headline" numberOfLines={3} style={{ color: on ? tint.onSolid : colors.ink }}>
        {label}
      </Text>
      <Text variant="caption" numberOfLines={1} style={{ color: on ? tint.onSolid : colors.ink2 }}>
        {line}
      </Text>
    </AnimatedPressable>
  )
}

function CafeCard({ place, tint }: { place: PublicPlace; tint: Tint }) {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { handlers, animatedStyle } = useAnimatedPress()
  const [failed, setFailed] = useState(false)
  const defs: AttributeDefinition[] = definitionsFor(useCategories(), placeCategory(place).id)
  const name = displayName(place)
  const photo = !!place.coverImage && !failed
  const closed = place.openStatus?.openNow === false
  const noise = optionRank(place, defs, 'noiseLevel')
  const noiseLabel = optionLabel(place, defs, 'noiseLevel')
  const price = optionLabel(place, defs, 'orderPrice')
  const sockets = trueLabels(place, defs, ['chargingSpots'])[0]
  const dist = place.distanceKm !== undefined ? distanceParts(place.distanceKm) : null
  const { headline, caption, tone } = statusHeadline(place.openStatus)
  return (
    <View style={styles.card}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={[name, headline, caption, price, noiseLabel ? `الضوضاء ${noiseLabel}` : null, sockets?.label]
          .filter(Boolean)
          .join('، ')}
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
            <View testID="cafe-fallback" style={styles.fallback}>
              <SteamMotif tint={tint.fg} />
              <Ionicons name="cafe" size={44} color={tint.fg} />
            </View>
          )}
        </View>
        <View style={styles.titleLine}>
          <Text variant="heading" numberOfLines={2} style={styles.flex}>
            {name}
          </Text>
          {dist ? <Text variant="numeral">{`⁦${dist.value}⁩ ${dist.unit}`}</Text> : null}
        </View>
        <Text variant="label" color={statusColor(tone)}>
          {[headline, caption].filter(Boolean).join(' · ')}
        </Text>
        {noise || price || sockets ? (
          <View style={styles.facts}>
            {noise && noiseLabel ? <NoiseMeter index={noise.index} count={noise.count} label={noiseLabel} tint={tint} /> : null}
            {price ? (
              <View style={styles.fact}>
                <Ionicons name="cafe-outline" size={16} color={tint.fg} />
                <Text variant="caption" color="ink2">
                  {price}
                </Text>
              </View>
            ) : null}
            {sockets ? (
              <View style={styles.fact}>
                <Ionicons name="flash-outline" size={16} color={tint.fg} />
                <Text variant="caption" color="ink2" numberOfLines={1}>
                  {sockets.label}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </AnimatedPressable>
      {place.phone ? <CallButton phone={place.phone} placeId={place.id} name={name} tint={tint} style={styles.call} /> : null}
    </View>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    flex: { flex: 1 },
    pad: { paddingHorizontal: space.lg },
    fill: { width: '100%', height: '100%' },
    header: { gap: space.xl, paddingTop: space.sm, paddingBottom: space.lg },
    sectionTitle: { marginBottom: space.md },
    moods: { flexDirection: 'row', gap: space.md, paddingHorizontal: space.lg },
    mood: { width: 188, minHeight: 168, borderRadius: radius.xl, padding: space.lg, justifyContent: 'flex-end', gap: space.xs, overflow: 'hidden' },
    moodGlyph: { position: 'absolute', top: -space.sm, end: -space.sm, opacity: 0.35 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    card: { marginHorizontal: space.lg, marginBottom: space.xxl },
    cardBody: { gap: space.sm },
    photo: { aspectRatio: 3 / 2, borderRadius: radius.xl, overflow: 'hidden' },
    photoClosed: { opacity: 0.55 },
    fallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    titleLine: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, paddingEnd: 44 + space.md },
    facts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.lg, paddingEnd: 44 + space.md },
    fact: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
    call: { position: 'absolute', end: 0, bottom: 0 },
  })
