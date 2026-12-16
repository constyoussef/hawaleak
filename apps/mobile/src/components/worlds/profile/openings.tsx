import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { AttributeDefinition, PublicPlace } from '@hawaleak/types'
import { useLocale } from '@hawaleak/i18n'
import { PlaceDoctors } from '@/components/doctors/PlaceDoctors'
import { StatusBlock } from '@/components/places/StatusBlock'
import { Numeral, SectionHeader, Text } from '@/components/ui'
import { useCategories } from '@/hooks/useCategories'
import { definitionsFor, placeCategory } from '@/lib/categories'
import { displayName, distanceParts, statusHeadline } from '@/lib/format'
import { useWorldsSharedStrings } from '@/i18n/worldsShared'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { NoiseMeter } from '../cafe/NoiseMeter'
import { CallButton } from '../shared/CallButton'
import { chosenLabels, optionLabel, optionRank, trueLabels } from '../shared/facts'
import { statusColor } from '../shared/StatusText'
import type { Tint } from '../shared/tint'
import { ProfileShell } from './ProfileShell'

type Icon = keyof typeof Ionicons.glyphMap

const useDefs = (place: PublicPlace): AttributeDefinition[] => definitionsFor(useCategories(), placeCategory(place).id)

/** A titled block of chips (ticks and words), used by several openings. Nothing renders when empty. */
function FactList({ title, labels, tint, icon = 'checkmark-circle' }: { title: string; labels: string[]; tint: Tint; icon?: Icon }) {
  const styles = useThemedStyles(makeStyles)
  if (labels.length === 0) return null
  return (
    <View style={styles.block}>
      <SectionHeader title={title} />
      <View style={styles.chips}>
        {labels.map((l) => (
          <View key={l} accessible accessibilityLabel={l} style={[styles.fact, { backgroundColor: tint.soft }]}>
            <Ionicons name={icon} size={16} color={tint.fg} />
            <Text variant="bodySmall">{l}</Text>
          </View>
        ))}
      </View>
    </View>
  )
}

/** A big labelled value: "Wait / under 15 minutes". */
function Stat({ label, value, tint }: { label: string; value: string; tint: Tint }) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={[styles.stat, { borderColor: tint.fg }]}>
      <Text variant="micro" color="ink2">
        {label}
      </Text>
      <Text variant="heading" numberOfLines={2}>
        {value}
      </Text>
    </View>
  )
}

/** Pharmacy: the answer and the call, no photo; then the services it really has. Only "call to ask". */
export function PharmacyProfile({ place, tint }: { place: PublicPlace; tint: Tint }) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const t = useWorldsSharedStrings()
  const defs = useDefs(place)
  const { headline, caption, tone } = statusHeadline(place.openStatus)
  const services = defs.filter((d) => d.type === 'BOOL').flatMap((d) => trueLabels(place, defs, [d.key]).map((item) => item.label))
  const name = displayName(place)
  return (
    <ProfileShell
      place={place}
      tint={tint}
      cover={false}
      opening={
        <>
          <View testID="pharmacy-answer" style={[styles.answer, { backgroundColor: tint.soft, borderColor: tint.fg }]}>
            <View accessible accessibilityLabel={[headline, caption].filter(Boolean).join(t.commaSeparator)} style={styles.answerStatus}>
              <Text variant="largeHeading" color={statusColor(tone)}>
                {headline}
              </Text>
              {caption ? <Text variant="bodyLarge" color="ink2">{caption}</Text> : null}
              {place.isOpen24Hours && !caption?.includes('24') ? <Text variant="label" style={{ color: colors.ink }}>{t.open24Hours}</Text> : null}
              {place.distanceKm !== undefined ? (
                <Numeral size="lg" value={distanceParts(place.distanceKm).value} unit={distanceParts(place.distanceKm).unit} />
              ) : null}
            </View>
            {place.phone ? (
              <CallButton phone={place.phone} placeId={place.id} name={name} tint={tint} variant="wide" label={t.callToAskMedicine} style={styles.wide} />
            ) : (
              <Text variant="bodySmall" color="ink2">
                {t.noPharmacyPhone}
              </Text>
            )}
          </View>
          <FactList title={t.servicesHeading} labels={services} tint={tint} />
        </>
      }
    />
  )
}

/** Clinic: leads with its doctors and their times. */
export function ClinicProfile({ place, tint }: { place: PublicPlace; tint: Tint }) {
  return (
    <ProfileShell
      place={place}
      tint={tint}
      opening={
        <>
          <StatusBlock place={place} />
          <PlaceDoctors placeId={place.id} />
        </>
      }
    />
  )
}

/** Cafe: the photo, then the mood facts (noise meter, drink price, wifi, work, sockets). */
export function CafeProfile({ place, tint }: { place: PublicPlace; tint: Tint }) {
  const styles = useThemedStyles(makeStyles)
  const t = useWorldsSharedStrings()
  const defs = useDefs(place)
  const noise = optionRank(place, defs, 'noiseLevel')
  const noiseLabel = optionLabel(place, defs, 'noiseLevel')
  const price = optionLabel(place, defs, 'orderPrice')
  const kind = optionLabel(place, defs, 'cafeType')
  const moods = trueLabels(place, defs, ['goodForWork', 'freeWifi', 'chargingSpots']).map((item) => item.label)
  return (
    <ProfileShell
      place={place}
      tint={tint}
      opening={
        <>
          <StatusBlock place={place} />
          {noise && noiseLabel ? (
            <View style={styles.block}>
              <SectionHeader title={t.atmosphereHeading} />
              <NoiseMeter index={noise.index} count={noise.count} label={noiseLabel} tint={tint} />
            </View>
          ) : null}
          {price || kind ? (
            <View style={styles.statRow}>
              {price ? <Stat label={t.drinkPriceLabel} value={price} tint={tint} /> : null}
              {kind ? <Stat label={t.typeLabel} value={kind} tint={tint} /> : null}
            </View>
          ) : null}
          <FactList title={t.goodForHeading} labels={moods} tint={tint} />
        </>
      }
    />
  )
}

/** Barbershop: the wait and walk-in first, then who it is for, the services, chairs and price. */
export function BarbershopProfile({ place, tint }: { place: PublicPlace; tint: Tint }) {
  const styles = useThemedStyles(makeStyles)
  const t = useWorldsSharedStrings()
  const defs = useDefs(place)
  const wait = optionLabel(place, defs, 'waitTime')
  const who = optionLabel(place, defs, 'barbershopType')
  const price = optionLabel(place, defs, 'priceRange')
  const entry = trueLabels(place, defs, ['walkIn', 'booking']).map((item) => item.label)
  const services = chosenLabels(place, defs, 'services')
  const chairsRaw = place.attributes?.chairCount
  const chairs =
    typeof chairsRaw === 'string' && /^\d+$/.test(chairsRaw.trim())
      ? t.chairsCount({ count: Number(chairsRaw) })
      : null
  return (
    <ProfileShell
      place={place}
      tint={tint}
      opening={
        <>
          <StatusBlock place={place} />
          <View style={styles.statRow}>
            {wait ? <Stat label={t.waitLabel} value={wait} tint={tint} /> : null}
            {who ? <Stat label={t.forWhoLabel} value={who} tint={tint} /> : null}
            {price ? <Stat label={t.pricesLabel} value={price} tint={tint} /> : null}
            {chairs ? <Stat label={t.salonLabel} value={chairs} tint={tint} /> : null}
          </View>
          <FactList title={t.entryHeading} labels={entry} tint={tint} icon="walk" />
          <FactList title={t.servicesHeading} labels={services} tint={tint} icon="cut" />
        </>
      }
    />
  )
}

const FACILITY_ICON: Record<string, Icon> = {
  pool: 'water',
  sauna: 'flame',
  personalTrainer: 'person',
  lockers: 'lock-closed',
  parking: 'car',
  cafeteria: 'cafe',
}

/** Gym: activities, subscriptions and the facilities it really has. */
export function GymProfile({ place, tint }: { place: PublicPlace; tint: Tint }) {
  const styles = useThemedStyles(makeStyles)
  const t = useWorldsSharedStrings()
  const defs = useDefs(place)
  const type = optionLabel(place, defs, 'gymType')
  const price = optionLabel(place, defs, 'monthlyPrice')
  const activities = chosenLabels(place, defs, 'activities')
  const subscriptions = chosenLabels(place, defs, 'subscriptions')
  const facilities = trueLabels(place, defs, Object.keys(FACILITY_ICON))
  return (
    <ProfileShell
      place={place}
      tint={tint}
      opening={
        <>
          <StatusBlock place={place} />
          <View style={styles.statRow}>
            {type ? <Stat label={t.typeLabel} value={type} tint={tint} /> : null}
            {price ? <Stat label={t.monthlyPriceLabel} value={price} tint={tint} /> : null}
          </View>
          <FactList title={t.activitiesHeading} labels={activities} tint={tint} icon="barbell" />
          <FactList title={t.subscriptionsHeading} labels={subscriptions} tint={tint} icon="ticket-outline" />
          {facilities.length > 0 ? (
            <View style={styles.block}>
              <SectionHeader title={t.facilitiesHeading} />
              <View style={styles.chips}>
                {facilities.map((f) => (
                  <View key={f.key} accessible accessibilityLabel={f.label} style={[styles.fact, { backgroundColor: tint.soft }]}>
                    <Ionicons name={FACILITY_ICON[f.key] ?? 'checkmark-circle'} size={16} color={tint.fg} />
                    <Text variant="bodySmall">{f.label}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </>
      }
    />
  )
}

/**
 * Lab, supermarket, makeup and anything else with a world but no page of its
 * own yet: the status, then every public yes/no and choice the category
 * defines, grouped by field (the words come from the definitions).
 */
export function FactsProfile({ place, tint, opening }: { place: PublicPlace; tint: Tint; opening?: ReactNode }) {
  const { locale } = useLocale()
  const t = useWorldsSharedStrings()
  const defs = useDefs(place)
  const groups = defs
    .filter((d) => d.type === 'MULTI_CHOICE' || d.type === 'CHOICE')
    .map((d) => ({ def: d, labels: d.type === 'MULTI_CHOICE' ? chosenLabels(place, defs, d.key) : [optionLabel(place, defs, d.key)].filter((x): x is string => !!x) }))
    .filter((g) => g.labels.length > 0)
  const bools = defs.filter((d) => d.type === 'BOOL').flatMap((d) => trueLabels(place, defs, [d.key]).map((item) => item.label))
  return (
    <ProfileShell
      place={place}
      tint={tint}
      opening={
        <>
          <StatusBlock place={place} />
          {opening}
          {groups.map((g) => (
            <FactList
              key={g.def.key}
              title={locale === 'en' ? g.def.labelEn || g.def.labelAr : g.def.labelAr}
              labels={g.labels}
              tint={tint}
            />
          ))}
          <FactList title={t.moreHeading} labels={bools} tint={tint} />
        </>
      }
    />
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    block: { gap: space.md },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    fact: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 36, paddingHorizontal: space.md, borderRadius: radius.pill },
    statRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
    stat: { flexBasis: '45%', flexGrow: 1, gap: space.hair, paddingStart: space.md, paddingVertical: space.xs, borderStartWidth: 3 },
    answer: { borderRadius: radius.xl, borderWidth: 1, padding: space.xl, gap: space.lg },
    answerStatus: { gap: space.xs },
    wide: { alignSelf: 'stretch' },
  })
