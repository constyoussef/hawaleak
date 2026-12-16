import { StyleSheet, View } from 'react-native'
import { Banner, Text } from '@/components/ui'
import { ai, aiKey } from '@/i18n/ai'
import { radius, space, useThemedStyles, type Theme } from '@/theme'
import type {
  ActionProposalItem,
  MapPayload,
  ClarificationOption,
  PlaceCardItem,
  UnknownPart,
  UserPart,
} from '@/lib/ai/types'
import { AiActionBar } from './AiActionBar'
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
  /** Live text of text parts still streaming (no part yet), oldest first. */
  liveText?: ReadonlyArray<string>
  /** Clarification options are tappable only on the latest settled message. */
  active?: boolean
  /** Which view the results open in (list or map). */
  view?: ResultsView
  onSelectPlace: (placeId: string) => void
  onAction: (item: ActionProposalItem) => void
  onChoose: (option: ClarificationOption, label: string) => void
  onRetry?: () => void
}

/** A user bubble, or an assistant message: its parts in order, plain text on the canvas. */
export function AiMessage({
  role,
  text,
  parts = [],
  liveText = [],
  active = false,
  view = 'list',
  onSelectPlace,
  onAction,
  onChoose,
  onRetry,
}: AiMessageProps) {
  const styles = useThemedStyles(makeStyles)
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
    p.type === 'notice' && (p as Extract<UserPart, { type: 'notice' }>).payload.noticeKey === 'medicineUnknown'
  // The medicine note is read first, before text and cards.
  const ordered = [...parts.filter(noteFirst), ...parts.filter((p) => !noteFirst(p))]
  const proposals = parts.flatMap((p) =>
    p.type === 'action_proposal' ? (p as Extract<UserPart, { type: 'action_proposal' }>).payload.items : [],
  )
  const inCards = proposals.filter((i) => places[i.placeId])
  const mapPayload =
    (parts.find((p) => p.type === 'map') as Extract<UserPart, { type: 'map' }> | undefined)?.payload ?? null
  const medicine = parts.some(
    (p) =>
      p.type === 'notice' &&
      (p as Extract<UserPart, { type: 'notice' }>).payload.noticeKey ===
        'medicineUnknown',
  )

  return (
    <View style={styles.assistant}>
      {ordered.map((part) => (
        <PartView
          key={part.partId}
          part={part}
          cards={cards}
          places={places}
          medicine={medicine}
          inCards={inCards}
          map={mapPayload}
          view={view}
          active={active}
          onSelectPlace={onSelectPlace}
          onAction={onAction}
          onChoose={onChoose}
          onRetry={onRetry}
        />
      ))}
      {liveText.map((live, i) => (
        <AiStreamingText key={`live-${i}`} text={live} streaming />
      ))}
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
  active: boolean
  onSelectPlace: (placeId: string) => void
  onAction: (item: ActionProposalItem) => void
  onChoose: (option: ClarificationOption, label: string) => void
  onRetry?: () => void
}) {
  const known = part as UserPart
  if (part.schemaVersion !== 1) return <Banner message={ai.part.unsupported} />
  switch (known.type) {
    case 'text':
      return <Text variant="body">{known.payload.text}</Text>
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
          headingKey={known.payload.headingKey}
          hideConfidence={medicine}
          actions={inCards}
          map={map}
          view={view}
          onSelect={onSelectPlace}
          onAction={onAction}
        />
      )
    case 'map':
      // The map shares the results block when there are cards; alone it is the list fallback.
      return cards.length > 0 ? null : <AiMapFallback payload={known.payload} cards={cards} />
    case 'action_proposal': {
      // Proposals for a place with a card live inside that card; the rest stay here.
      const rest = known.payload.items.filter((i) => !places[i.placeId])
      return rest.length > 0 ? (
        <AiActionBar items={rest} places={places} onRun={onAction} />
      ) : null
    }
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
  })
