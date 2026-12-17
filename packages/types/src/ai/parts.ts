/** User-visible message parts (streaming-protocol.md section 5). Every part is schema version 1. */

export type AiUserPartType =
  | 'text'
  | 'status'
  | 'place_cards'
  | 'product_cards'
  | 'map'
  | 'comparison'
  | 'action_proposal'
  | 'clarification'
  | 'notice'
  | 'error'

interface AiPartBase<TType extends AiUserPartType, TPayload> {
  partId: string // uuidv7, stable for the life of the part
  messageId: string // the assistant message this part belongs to
  ordinal: number // display order inside the message, from 0
  type: TType
  schemaVersion: 1
  payload: TPayload
  createdAt: string
}

// ---- payloads ----------------------------------------------------------------

export interface AiTextPayload {
  text: string // plain text, max 4000 characters
  /** Conversational answers only: up to 3 example prompts shown as chips; a tap sends that text. Absent otherwise. */
  suggestions?: string[]
}

export interface AiStatusPayload {
  statusKey: string // `ai.status.*`
  params?: Record<string, string | number>
}

export type AiMatchReason = 'name' | 'category' | 'offering' | 'district'
export type AiAvailabilityState =
  | 'verified'
  | 'business_reported'
  | 'unknown'
  | 'outdated'
export type AiConfidence = 'high' | 'medium' | 'low'

export interface AiPlaceCardItem {
  placeId: string
  name: string
  nameAr: string | null
  categorySlug: string
  lat: number
  lng: number
  distanceKm: number | null
  distanceKind: 'straight_line'
  openNow: boolean | null
  closesAt: string | null
  opensAt: string | null
  phone: string | null
  whatsapp: string | null
  matchReason: AiMatchReason
  matchedOffering: string | null
  availability: AiAvailabilityState
  availabilityCheckedAt: string | null
  confidence: AiConfidence
}

export interface AiPlaceCardsPayload {
  items: AiPlaceCardItem[] // 1..10, already in final display order
  headingKey: string | null
  searchedRadiusKm: number | null
}

export interface AiMapPin {
  placeId: string
  lat: number
  lng: number
  rank: number // 1 = best
}

export interface AiMapBounds {
  south: number
  west: number
  north: number
  east: number
}

export interface AiMapPayload {
  pins: AiMapPin[]
  bounds: AiMapBounds | null
  showUserLocation: boolean
}

export type AiClientAction =
  | 'open_place'
  | 'directions'
  | 'call'
  | 'whatsapp'
  | 'save_place'

export interface AiActionProposalItem {
  action: AiClientAction
  placeId: string
  labelKey: string
}

export interface AiActionProposalPayload {
  items: AiActionProposalItem[] // 1..5
}

export interface AiClarificationOption {
  id: string
  labelKey: string | null
  label: string | null
}

export interface AiClarificationPayload {
  askFor: 'location' | 'item' | 'other'
  questionKey: string | null
  text: string | null
  options: AiClarificationOption[] // 0..4
  allowFreeText: boolean
}

export type AiNoticeKey =
  | 'medicineUnknown'
  | 'availabilityUnknown'
  | 'partialResults'
  | 'radiusWidened'
  | 'hoursUnknown'
  | 'nothingFound'
  | 'resultsOutsideArea'
  | 'categoryNotAvailable'
  | 'locationApproximate'

export interface AiNoticePayload {
  noticeKey: AiNoticeKey
  level: 'info' | 'warning'
  params: Record<string, string | number> | null
}

export interface AiErrorPayload {
  errorKey: string // `ai.error.*`
  retryable: boolean
}

// ---- parts ---------------------------------------------------------------------

export type AiTextPart = AiPartBase<'text', AiTextPayload>
export type AiStatusPart = AiPartBase<'status', AiStatusPayload>
export type AiPlaceCardsPart = AiPartBase<'place_cards', AiPlaceCardsPayload>
export type AiMapPart = AiPartBase<'map', AiMapPayload>
export type AiActionProposalPart = AiPartBase<
  'action_proposal',
  AiActionProposalPayload
>
export type AiClarificationPart = AiPartBase<
  'clarification',
  AiClarificationPayload
>
export type AiNoticePart = AiPartBase<'notice', AiNoticePayload>
export type AiErrorPart = AiPartBase<'error', AiErrorPayload>

/** Serialised models always send every key: a field that may be empty is `null`, never absent.
 * `status`, `product_cards` and `comparison` are reserved (FUTURE or not emitted in v1) and have no payload type yet. */
export type AiUserPart =
  | AiTextPart
  | AiStatusPart
  | AiPlaceCardsPart
  | AiMapPart
  | AiActionProposalPart
  | AiClarificationPart
  | AiNoticePart
  | AiErrorPart

/** What a client really receives: a part it knows, or one it does not. */
export interface AiUnknownPart {
  partId: string
  messageId: string
  ordinal: number
  type: string
  schemaVersion: number
  payload: unknown
  createdAt: string
}
