import { callPlace, whatsappPlace } from '@/lib/contact'
import { openDirections } from '@/lib/directions'
import { useSavedStore } from '@/store/useSavedStore'
import type {
  ActionProposalItem,
  ClientAction,
  PlaceCardItem,
} from '@/lib/ai/types'

const KNOWN: ReadonlySet<string> = new Set<ClientAction>([
  'open_place',
  'directions',
  'call',
  'whatsapp',
  'save_place',
])

/** Whether a card can take this action at all (a call needs a number). */
export function canRun(action: string, place: PlaceCardItem): boolean {
  if (!KNOWN.has(action)) return false
  if (action === 'call') return !!place.phone
  if (action === 'whatsapp') return !!(place.whatsapp ?? place.phone)
  return true
}

/**
 * The only gate for action proposals (Phase 6). A proposal is kept only when
 * its placeId is a card of the SAME assistant message (`cards` must be that
 * message's own place cards, never the latest message's or the conversation's),
 * the action is one the app knows, and the card can take it. Duplicates
 * (same place and action) are dropped; order is kept. Pure.
 */
export function validProposals(
  cards: ReadonlyArray<PlaceCardItem>,
  proposals: ReadonlyArray<ActionProposalItem>,
): ActionProposalItem[] {
  const byId = new Map(cards.map((c) => [c.placeId, c]))
  const seen = new Set<string>()
  const kept: ActionProposalItem[] = []
  for (const p of proposals) {
    const place = byId.get(p.placeId)
    if (!place || !canRun(p.action, place)) continue
    const key = `${p.placeId}:${p.action}`
    if (seen.has(key)) continue
    seen.add(key)
    kept.push(p)
  }
  return kept
}

export interface ActionContext {
  /** Opens an app route (the place screen). */
  push: (href: string) => void
  /** A short note ("saved places stay on this device"). */
  notify: (message: string) => void
  /** Text of that note. */
  savedNote: string
}

/**
 * Run one action the user tapped, on the device. No server write: call,
 * WhatsApp and directions record the same usage event as a place screen (the
 * helpers do it); save is the device-local saved store (a tap again removes).
 * The first save ever on this device shows the note.
 */
export function runClientAction(
  item: ActionProposalItem,
  place: PlaceCardItem,
  ctx: ActionContext,
): void {
  if (item.placeId !== place.placeId || !canRun(item.action, place)) return
  switch (item.action) {
    case 'open_place':
      ctx.push(`/place/${place.placeId}`)
      break
    case 'directions':
      void openDirections({
        id: place.placeId,
        lat: place.lat,
        lng: place.lng,
        name: place.name,
        nameAr: place.nameAr,
      })
      break
    case 'call':
      void callPlace(place.phone!, place.placeId)
      break
    case 'whatsapp':
      void whatsappPlace((place.whatsapp ?? place.phone)!, place.placeId)
      break
    case 'save_place': {
      const { saved, setSaved } = useSavedStore.getState()
      const was = !!saved[place.placeId]
      const first = !was && Object.keys(saved).length === 0
      setSaved(place.placeId, !was)
      if (first) ctx.notify(ctx.savedNote)
      break
    }
  }
}
