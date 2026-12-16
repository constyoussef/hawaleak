import { useAccentTint, useTint } from '../shared/tint'
import { makeupAccent } from '../makeup/accent'
import { GymScreen } from '../gym/GymScreen'
import { useGymTint } from '../gym/GymWorld'
import type { WorldProfileProps } from '../world'
import { BarbershopProfile, CafeProfile, ClinicProfile, FactsProfile, GymProfile, PharmacyProfile } from './openings'

/** The place pages the registry points at: each resolves its world's tint (the category's colour, or the world's own) and draws that world's opening. */
export function PharmacyPage({ place }: WorldProfileProps) {
  return <PharmacyProfile place={place} tint={useTint(place.category.colorKey)} />
}
export function ClinicPage({ place }: WorldProfileProps) {
  return <ClinicProfile place={place} tint={useTint(place.category.colorKey)} />
}
export function CafePage({ place }: WorldProfileProps) {
  return <CafeProfile place={place} tint={useTint(place.category.colorKey)} />
}
export function BarbershopPage({ place }: WorldProfileProps) {
  return <BarbershopProfile place={place} tint={useTint(place.category.colorKey)} />
}
export function GymPage({ place }: WorldProfileProps) {
  return (
    <GymScreen>
      <GymInner place={place} />
    </GymScreen>
  )
}
function GymInner({ place }: WorldProfileProps) {
  return <GymProfile place={place} tint={useGymTint()} />
}
export function FactsPage({ place }: WorldProfileProps) {
  return <FactsProfile place={place} tint={useTint(place.category.colorKey)} />
}
export function MakeupPage({ place }: WorldProfileProps) {
  return <FactsProfile place={place} tint={useAccentTint(makeupAccent)} />
}
