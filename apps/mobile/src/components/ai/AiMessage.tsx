import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Banner, Text } from '@/components/ui'
import { ai, aiKey } from '@/i18n/ai'
import { Arc } from '@/components/ui'
import { radius, space, useThemedStyles, type Theme } from '@/theme'
import { useAiMotion } from './motion'
import type {
  ActionProposalItem,
  MapPayload,
  ClarificationOption,
  PlaceCardItem,
  UnknownPart,
  UserPart,
} from '@/lib/ai/types'
import { validProposals } from '@/lib/ai/actions'
import { AiChip } from './AiChip'
import { AiClarification } from './AiClarification'
import { AiErrorState } from './AiErrorState'
import { AiMapFallback } from './AiMapFallback'
import { AiNotice } from './AiNotice'
import { AiResultsView, type ResultsView } from './AiResultsView'
import { AiStreamingText } from './AiStreamingText'

export interface AiMessageProps {
  role: 'user' | 'assistant'
  /** User messages: the words. */
  text?: string
  /** Assistant messages: the parts, already in display order. */
  parts?: ReadonlyArray<UserPart | UnknownPart>
  /** Live text of text parts still streaming (no part yet), oldest first, by partId. */
  liveText?: ReadonlyArray<{ partId: string; text: string }>
  /** Clarification options are tappable only on the latest settled message. */
  active?: boolean
  /** Which view the results open in (list or map). */
  view?: ResultsView
  /** The device's own point for the map's user dot. */
  userLocation?: { lat: number; lng: number } | null
  onSelectPlace: (placeId: string) => void
  onAction: (item: ActionProposalItem, place: PlaceCardItem) => void
  onChoose: (option: ClarificationOption, label: string) => void
  /** A tapped suggestion chip sends that text as a new message. */
  onSuggest?: (text: string) => void
  onRetry?: () => void
}

/** A user bubble, or an assistant message: its parts in order, plain text on the canvas. */
export const AiMessage = memo(function AiMessage({
  role,
  text,
  parts = [],
  liveText = [],
  active = false,
  view = 'list',
  userLocation = null,
  onSelectPlace,
  onAction,
  onChoose,
  onSuggest,
  onRetry,
}: AiMessageProps) {
  const styles = useThemedStyles(makeStyles)
  const { rise, fadeIn, layout } = useAiMotion()
  if (role === 'user') {
    return (
      <View style={styles.bubble}>
        <Text variant="body">{text}</Text>
      </View>
    )
  }

  const cards = parts
    .filter(
      (p): p is Extract<UserPart, { type: 'place_cards' }> =>
        p.type === 'place_cards',
    )
    .flatMap((p) => p.payload.items)
  const places: Record<string, PlaceCardItem> = Object.fromEntries(
    cards.map((c) => [c.placeId, c]),
  )
  const noteFirst = (p: UserPart | UnknownPart) =>
    p.type === 'notice' &&
    (p as Extract<UserPart, { type: 'notice' }>).payload.noticeKey ===
      'medicineUnknown'
  // The medicine note is read first, before text and cards.
  const ordered = [
    ...parts.filter(noteFirst),
    ...parts.filter((p) => !noteFirst(p)),
  ]
  const proposals = parts.flatMap((p) =>
    p.type === 'action_proposal'
      ? (p as Extract<UserPart, { type: 'action_proposal' }>).payload.items
      : [],
  )
  // Only proposals for a card of THIS message are ever rendered (Phase 6).
  const inCards = validProposals(cards, proposals)
  const mapPayload =
    (
      parts.find((p) => p.type === 'map') as
        | Extract<UserPart, { type: 'map' }>
        | undefined
    )?.payload ?? null
  const medicine = parts.some(
    (p) =>
      p.type === 'notice' &&
      (p as Extract<UserPart, { type: 'notice' }>).payload.noticeKey ===
        'medicineUnknown',
  )

  const liveOnly = liveText.filter(
    (l) => !parts.some((p) => p.partId === l.partId),
  )
  // A text block is the same element (same key, same type) while it streams and once it is final, so nothing swaps or jumps.
  return (
    <View style={styles.assistant}>
      {ordered.length + liveOnly.length > 0 ? (
        <Animated.View entering={fadeIn} style={styles.voice}>
          {/* The app's own mark (as in the wordmark): who is speaking. */}
          <Arc size={20} thickness={2.5} rotate={-20} dot={7} />
        </Animated.View>
      ) : null}
      {ordered.map((part) => (
        <Animated.View
          key={part.partId}
          layout={layout}
          entering={
            part.type === 'place_cards' || part.type === 'text'
              ? undefined
              : rise(0)
          }
        >
          {part.type === 'text' && part.schemaVersion === 1 ? (
            <TextBlock
              payload={(part as Extract<UserPart, { type: 'text' }>).payload}
              active={active}
              onSuggest={onSuggest}
            />
          ) : (
            <PartView
              part={part}
              cards={cards}
              places={places}
              medicine={medicine}
              inCards={inCards}
              map={mapPayload}
              view={view}
              userLocation={userLocation}
              active={active}
              onSelectPlace={onSelectPlace}
              onAction={onAction}
              onChoose={onChoose}
              onRetry={onRetry}
            />
          )}
        </Animated.View>
      ))}
      {liveOnly.map((live) => (
        <Animated.View key={live.partId} layout={layout}>
          <AiStreamingText text={live.text} streaming />
        </Animated.View>
      ))}
    </View>
  )
})

/** The assistant's words, and for a conversational answer its example prompts as chips (a tap sends that text). */
function TextBlock({
  payload,
  active,
  onSuggest,
}: {
  payload: { text: string; suggestions?: string[] }
  active: boolean
  onSuggest?: (text: string) => void
}) {
  const styles = useThemedStyles(makeStyles)
  const suggestions = payload.suggestions ?? []
  return (
    <View style={styles.assistant}>
      <AiStreamingText text={payload.text} streaming={false} />
      {suggestions.length > 0 ? (
        <View testID="ai-suggestions" style={styles.suggestions}>
          {suggestions.map((text) => (
            <AiChip
              key={text}
              label={text}
              disabled={!active || !onSuggest}
              onPress={() => onSuggest?.(text)}
            />
          ))}
        </View>
      ) : null}
    </View>
  )
}

function PartView({
  part,
  cards,
  places,
  medicine,
  inCards,
  map,
  view,
  userLocation,
  active,
  onSelectPlace,
  onAction,
  onChoose,
  onRetry,
}: {
  part: UserPart | UnknownPart
  cards: ReadonlyArray<PlaceCardItem>
  places: Readonly<Record<string, PlaceCardItem>>
  medicine: boolean
  inCards: ReadonlyArray<ActionProposalItem>
  map: MapPayload | null
  view: ResultsView
  userLocation: { lat: number; lng: number } | null
  active: boolean
  onSelectPlace: (placeId: string) => void
  onAction: (item: ActionProposalItem, place: PlaceCardItem) => void
  onChoose: (option: ClarificationOption, label: string) => void
  onRetry?: () => void
}) {
  const known = part as UserPart
  if (part.schemaVersion !== 1) return <Banner message={ai.part.unsupported} />
  switch (known.type) {
    case 'text':
      return <AiStreamingText text={known.payload.text} streaming={false} />
    case 'status':
      return (
        <Banner
          message={aiKey(known.payload.statusKey, known.payload.params)}
        />
      )
    case 'notice':
      return <AiNotice payload={known.payload} />
    case 'place_cards':
      return (
        <AiResultsView
          items={known.payload.items}
          headingKey={known.payload.headingKey ?? undefined}
          hideConfidence={medicine}
          actions={inCards}
          map={map}
          userLocation={userLocation}
          view={view}
          onSelect={onSelectPlace}
          onAction={(item) => {
            const place = places[item.placeId]
            if (place) onAction(item, place)
          }}
          filterable={active}
        />
      )
    case 'map':
      // The map shares the results block when there are cards; alone it is the list fallback.
      return cards.length > 0 ? null : (
        <AiMapFallback payload={known.payload} cards={cards} />
      )
    case 'action_proposal':
      // Proposals show as pills inside their card; one for a place with no card in this message is never shown.
      return null
    case 'clarification':
      return (
        <AiClarification
          payload={known.payload}
          active={active}
          onChoose={onChoose}
        />
      )
    case 'error':
      return (
        <AiErrorState
          errorKey={known.payload.errorKey}
          retryable={known.payload.retryable}
          onRetry={onRetry}
        />
      )
    default:
      return <Banner message={ai.part.unsupported} />
  }
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    bubble: {
      alignSelf: 'flex-start',
      borderRadius: radius.xl,
      backgroundColor: t.colors.brandSoft,
      maxWidth: '85%',
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
    },
    assistant: { gap: space.lg },
    voice: { alignSelf: 'flex-start' },
    suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  })
