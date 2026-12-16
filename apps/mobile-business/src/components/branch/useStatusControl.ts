import { useState } from 'react'
import type { OwnerPlace, StatusOverrideInput } from '@hawaleak/types'
import { StatusOverride } from '@hawaleak/types'
import { setBranchStatus } from '@/lib/ownerApi'
import { activeOverride, overrideUntil, type UntilPreset } from '@/lib/ownerStatus'
import { useSaver } from './useSaver'

/**
 * The open/closed override of one branch (PUT /owner/places/:id/status),
 * shared by the branch screen and the shop front so both behave the same.
 */
export function useStatusControl(place: OwnerPlace, onPlace: (p: OwnerPlace) => void) {
  const saver = useSaver()
  const [sheet, setSheet] = useState(false)
  const override = activeOverride(place)
  const isOpen = place.openStatus?.openNow === true

  const send = async (input: StatusOverrideInput) => {
    const next = await saver.run(() => setBranchStatus(place.id, input))
    if (next) {
      setSheet(false)
      onPlace(next)
    }
  }
  /** Flip to the other state until a preset time. */
  const flipUntil = (key: UntilPreset) =>
    send({ status: isOpen ? StatusOverride.CLOSED : StatusOverride.OPEN, until: overrideUntil(key) })
  const clear = () => send({ status: null })
  const ask = () => {
    saver.clear()
    setSheet(true)
  }
  return { saver, sheet, setSheet, override, isOpen, flipUntil, clear, ask }
}
