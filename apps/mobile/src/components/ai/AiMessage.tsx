import { StyleSheet, View } from 'react-native'
import { Banner, Surface, Text } from '@/components/ui'
import { ai, aiKey } from '@/i18n/ai'
import { radius, space, useThemedStyles, type Theme } from '@/theme'
import type {
  ActionProposalItem,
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
import { AiPlaceResults } from './AiPlaceResults'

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
  onSelectPlace,
  onAction,
  onChoose,
  onRetry,
}: AiMessageProps) {
  const styles = useThemedStyles(makeStyles)
  if (role === 'user') {
    return (
      <Surface variant="sunken" radius={radius.lg} style={styles.bubble}>
        <Text variant="body">{text}</Text>
      </Surface>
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
          active={active}
          onSelectPlace={onSelectPlace}
          onAction={onAction}
          onChoose={onChoose}
          onRetry={onRetry}
        />
      ))}
      {liveText.map((live, i) => (
        <Text key={`live-${i}`} variant="body">
          {live}
        </Text>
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
        <AiPlaceResults
          items={known.payload.items}
          headingKey={known.payload.headingKey}
          hideConfidence={medicine}
          onSelect={onSelectPlace}
          actions={inCards}
          onAction={onAction}
        />
      )
    case 'map':
      return <AiMapFallback payload={known.payload} cards={cards} />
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

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    bubble: {
      alignSelf: 'flex-start',
      maxWidth: '85%',
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
    },
    assistant: { gap: space.lg },
  })
