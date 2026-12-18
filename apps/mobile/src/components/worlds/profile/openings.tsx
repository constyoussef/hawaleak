import type { ReactNode } from 'react'
import { Ionicons } from '@expo/vector-icons'
import type { AttributeDefinition, PublicPlace } from '@hawaleak/types'
import { useLocale } from '@hawaleak/i18n'
import { PlaceDoctors } from '@/components/doctors/PlaceDoctors'
import type { DetailGroup, DetailItem } from '@/components/places/DetailsSection'
import { priceText } from '@/components/places/placeFacts'
import { useCategories } from '@/hooks/useCategories'
import { definitionsFor, placeCategory } from '@/lib/categories'
import { useWorldsSharedStrings } from '@/i18n/worldsShared'
import { chosenLabels, definition, optionLabel, trueLabels } from '../shared/facts'
import type { Tint } from '../shared/tint'
import { ProfileShell } from './ProfileShell'

type Icon = keyof typeof Ionicons.glyphMap

const useDefs = (place: PublicPlace): AttributeDefinition[] => definitionsFor(useCategories(), placeCategory(place).id)

/** Labels as plain icon rows (a tick, or the given glyph). */
const rows = (prefix: string, labels: string[], icon: Icon = 'checkmark-circle-outline'): DetailItem[] =>
  labels.map((label) => ({ key: `${prefix}:${label}`, icon, label }))

/** A fact with a value: "Wait / under 15 minutes". Nothing when the value is missing. */
const fact = (key: string, icon: Icon, label: string, value: string | null | undefined): DetailItem[] =>
  value ? [{ key, icon, label, value }] : []

const group = (key: string, items: DetailItem[], title?: string): DetailGroup => ({ key, title, items })

/** Pharmacy: the services it really has. The answer (open now, until when, how far) and the call are the shared header and action row. */
export function PharmacyProfile({ place, tint }: { place: PublicPlace; tint: Tint }) {
  const t = useWorldsSharedStrings()
  const defs = useDefs(place)
  const services = defs.filter((d) => d.type === 'BOOL').flatMap((d) => trueLabels(place, defs, [d.key]).map((item) => item.label))
  return <ProfileShell place={place} tint={tint} details={[group('services', rows('service', services), t.servicesHeading)]} />
}

/** Clinic: leads with its doctors and their times. */
export function ClinicProfile({ place, tint }: { place: PublicPlace; tint: Tint }) {
  return <ProfileShell place={place} tint={tint} opening={<PlaceDoctors placeId={place.id} />} />
}

/** Cafe: the mood facts (noise, drink price, wifi, work, sockets) as rows; the kind of cafe is the sub-type under the name. */
export function CafeProfile({ place, tint }: { place: PublicPlace; tint: Tint }) {
  const { locale } = useLocale()
  const t = useWorldsSharedStrings()
  const defs = useDefs(place)
  const noiseLabel = optionLabel(place, defs, 'noiseLevel')
  const price = priceText(place, defs, 'orderPrice', ['avgOrderPrice'], locale)
  const kind = optionLabel(place, defs, 'cafeType')
  const moods = trueLabels(place, defs, ['goodForWork', 'freeWifi', 'chargingSpots']).map((item) => item.label)
  const details = [
    group('atmosphere', [
      ...fact('noise', 'volume-medium-outline', definition(defs, 'noiseLevel')?.labelAr ?? t.atmosphereHeading, noiseLabel),
      ...fact('price', 'cafe-outline', t.drinkPriceLabel, price),
    ]),
    group('goodFor', rows('mood', moods), t.goodForHeading),
  ]
  return <ProfileShell place={place} tint={tint} subtype={kind} details={details} />
}

/** Barbershop: the wait, who it is for, prices and chairs, then walk-in/booking and the services. */
export function BarbershopProfile({ place, tint }: { place: PublicPlace; tint: Tint }) {
  const t = useWorldsSharedStrings()
  const defs = useDefs(place)
  const wait = optionLabel(place, defs, 'waitTime')
  const who = optionLabel(place, defs, 'barbershopType')
  const price = optionLabel(place, defs, 'priceRange')
  const entry = trueLabels(place, defs, ['walkIn', 'booking']).map((item) => item.label)
  const services = chosenLabels(place, defs, 'services')
  const chairsRaw = place.attributes?.chairCount
  const chairs =
    typeof chairsRaw === 'string' && /^\d+$/.test(chairsRaw.trim()) ? t.chairsCount({ count: Number(chairsRaw) }) : null
  const details = [
    group('facts', [
      ...fact('wait', 'time-outline', t.waitLabel, wait),
      ...fact('price', 'cash-outline', t.pricesLabel, price),
      ...fact('chairs', 'cut-outline', t.salonLabel, chairs),
    ]),
    group('entry', rows('entry', entry, 'walk-outline'), t.entryHeading),
    group('services', rows('service', services, 'cut-outline'), t.servicesHeading),
  ]
  return <ProfileShell place={place} tint={tint} subtype={who} details={details} />
}

const FACILITY_ICON: Record<string, Icon> = {
  pool: 'water-outline',
  sauna: 'flame-outline',
  personalTrainer: 'person-outline',
  lockers: 'lock-closed-outline',
  parking: 'car-outline',
  cafeteria: 'cafe-outline',
}

/** Gym: monthly price, activities, subscriptions and the facilities it really has; the gym type is the sub-type. */
export function GymProfile({ place, tint }: { place: PublicPlace; tint: Tint }) {
  const t = useWorldsSharedStrings()
  const defs = useDefs(place)
  const type = optionLabel(place, defs, 'gymType')
  const price = optionLabel(place, defs, 'monthlyPrice')
  const activities = chosenLabels(place, defs, 'activities')
  const subscriptions = chosenLabels(place, defs, 'subscriptions')
  const facilities = trueLabels(place, defs, Object.keys(FACILITY_ICON))
  const details = [
    group('price', fact('price', 'cash-outline', t.monthlyPriceLabel, price)),
    group('activities', rows('activity', activities, 'barbell-outline'), t.activitiesHeading),
    group('subscriptions', rows('subscription', subscriptions, 'ticket-outline'), t.subscriptionsHeading),
    group(
      'facilities',
      facilities.map((f) => ({ key: f.key, icon: FACILITY_ICON[f.key] ?? 'checkmark-circle-outline', label: f.label })),
      t.facilitiesHeading,
    ),
  ]
  return <ProfileShell place={place} tint={tint} subtype={type} details={details} />
}

/**
 * Lab, supermarket, makeup and anything else with a world but no page of its
 * own yet: every public yes/no and choice the category defines, grouped by
 * field (the words come from the definitions).
 */
export function FactsProfile({ place, tint, opening }: { place: PublicPlace; tint: Tint; opening?: ReactNode }) {
  const { locale } = useLocale()
  const t = useWorldsSharedStrings()
  const defs = useDefs(place)
  const fields = defs
    .filter((d) => d.type === 'MULTI_CHOICE' || d.type === 'CHOICE')
    .map((d) =>
      group(
        d.key,
        rows(d.key, d.type === 'MULTI_CHOICE' ? chosenLabels(place, defs, d.key) : [optionLabel(place, defs, d.key)].filter((x): x is string => !!x)),
        locale === 'en' ? d.labelEn || d.labelAr : d.labelAr,
      ),
    )
  const bools = defs.filter((d) => d.type === 'BOOL').flatMap((d) => trueLabels(place, defs, [d.key]).map((item) => item.label))
  return <ProfileShell place={place} tint={tint} opening={opening} details={[...fields, group('more', rows('more', bools), t.moreHeading)]} />
}
