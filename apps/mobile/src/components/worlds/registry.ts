import { EmberScreen } from '@/components/restaurants/EmberScreen'
import { RestaurantProfile } from '@/components/restaurants/RestaurantProfile'
import { RestaurantsScreen } from '@/components/restaurants/RestaurantsScreen'
import { LabWorld } from './lab/LabWorld'
import { makeupAccent } from './makeup/accent'
import { MakeupWorld } from './makeup/MakeupWorld'
import { SupermarketWorld } from './supermarket/SupermarketWorld'
import { BarbershopWorld } from './barbershop/BarbershopWorld'
import { CafeWorld } from './cafe/CafeWorld'
import { consumerGym } from '@hawaleak/tokens'
import { GymScreen } from './gym/GymScreen'
import { GymWorld } from './gym/GymWorld'
import { BarbershopPage, CafePage, ClinicPage, FactsPage, GymPage, MakeupPage, PharmacyPage } from './profile/pages'
import { ClinicsWorld } from './clinics/ClinicsWorld'
import { GenericWorld } from './generic/GenericWorld'
import {
  ArcMotif,
  BarbellMotif,
  CrossMotif,
  PulseMotif,
  RingsMotif,
  ShelvesMotif,
  SwatchMotif,
  TickLinesMotif,
  SteamMotif,
  StripesMotif,
} from './motifs'
import { PharmacyWorld } from './pharmacy/PharmacyWorld'
import type { World } from './world'

/**
 * Category slug -> its world. A category with no entry (labs, supermarkets,
 * anything the admin adds) gets the generic world, which is built from the
 * category's own data. A
 * category that lists doctors and has no world of its own gets the clinics one.
 */
/** The gym's colour on home (its tile): the same pink as its world, not the category's olive. */
const gymAccent = () => consumerGym.brand

const WORLDS: Record<string, World> = {
  restaurant: { List: RestaurantsScreen, Profile: RestaurantProfile, Frame: EmberScreen, tile: RingsMotif },
  pharmacy: { List: PharmacyWorld, Profile: PharmacyPage, tile: CrossMotif },
  clinic: { List: ClinicsWorld, Profile: ClinicPage, tile: PulseMotif },
  cafe: { List: CafeWorld, Profile: CafePage, tile: SteamMotif },
  barbershop: { List: BarbershopWorld, Profile: BarbershopPage, tile: StripesMotif },
  gym: { List: GymWorld, Profile: GymPage, Frame: GymScreen, tile: BarbellMotif, accent: gymAccent },
  // Categories the admin adds as data: a world is picked by slug when one exists.
  lab: { List: LabWorld, Profile: FactsPage, tile: TickLinesMotif },
  supermarket: { List: SupermarketWorld, Profile: FactsPage, tile: ShelvesMotif },
  makeup: { List: MakeupWorld, Profile: MakeupPage, tile: SwatchMotif, accent: makeupAccent },
}

const GENERIC: World = { List: GenericWorld, tile: ArcMotif }
const CLINICS: World = WORLDS.clinic

/** What picks a world: the slug, and whether the category lists doctors (such a category gets the clinics world until it has its own). */
export interface WorldRef {
  slug: string
  supportsDoctors?: boolean
}

/** The world of a category (never undefined). */
export function worldFor(category: WorldRef | undefined | null): World {
  if (!category) return GENERIC
  return WORLDS[category.slug] ?? (category.supportsDoctors ? CLINICS : GENERIC)
}
