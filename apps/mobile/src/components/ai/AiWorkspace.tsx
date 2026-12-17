import { useCallback, useEffect, useMemo, useRef } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Text, useToast } from '@/components/ui'
import { ai } from '@/i18n/ai'
import { haptics } from '@/lib/haptics'
import { useAiWorkspaceStore } from '@/store/useAiWorkspaceStore'
import { space, useMotion } from '@/theme'
import type {
  ActionProposalItem,
  ClarificationOption,
  PlaceCardItem,
  TraceStep,
  UnknownPart,
  UserPart,
} from '@/lib/ai/types'
import { AiAgentTrace } from './AiAgentTrace'
import { AiEmptyState } from './AiEmptyState'
import { AiErrorState } from './AiErrorState'
import { AiChip } from './AiChip'
import { AiFollowUps, type FollowUp } from './AiFollowUps'
import { AiLocationGate } from './AiLocationGate'
import { AiMessage } from './AiMessage'
import { AiRadar } from './AiRadar'
import { AiStatusLine } from './AiStatusLine'
import { useAiMotion } from './motion'

/** How long after a run ends the view keeps returning to the start of the answer while the page lays out. */
const SETTLE_MS = 1200

export interface AiWorkspaceProps {
  /** A card was tapped: open the place page. */
  onOpenPlace?: (placeId: string) => void
  /** An action chip was tapped (call, directions, ...): the screen runs it with the card's data. */
  onRunAction?: (item: ActionProposalItem, place: PlaceCardItem) => void
  /** Open the area picker. */
  onPickArea?: () => void
  /** Open the phone's settings (location was blocked). */
  onOpenSettings?: () => void
}

/** The screen body: the conversation, the live trace and radar while a run streams, the follow-up chips after it. */
/** A conversational answer runs one step only (understanding): no trace chip for it. */
const understandingOnly = (steps: ReadonlyArray<TraceStep>) =>
  steps.every((s) => s.kind === 'thinking' && s.phase === 'understanding')

export function AiWorkspace({
  onOpenPlace,
  onRunAction,
  onPickArea,
  onOpenSettings,
}: AiWorkspaceProps = {}) {
  const toast = useToast()
  const { reduced } = useMotion()
  const { layout } = useAiMotion()
  const scroll = useRef<ScrollView>(null)
  /** Top edge of each message inside the scroll content, from onLayout. */
  const tops = useRef(new Map<string, number>())
  const messages = useAiWorkspaceStore((s) => s.messages)
  const workspace = useAiWorkspaceStore((s) => s.workspace)
  const viewOverride = useAiWorkspaceStore((s) => s.viewOverride)
  const send = useAiWorkspaceStore((s) => s.send)
  const setView = useAiWorkspaceStore((s) => s.setView)
  const retry = useAiWorkspaceStore((s) => s.retry)
  const recover = useAiWorkspaceStore((s) => s.recover)
  const failure = useAiWorkspaceStore((s) => s.failure)
  const connection = useAiWorkspaceStore((s) => s.connection)
  const sending = useAiWorkspaceStore((s) => s.sending)
  const loadingHistory = useAiWorkspaceStore((s) => s.loadingHistory)
  const awaitingLocation = useAiWorkspaceStore((s) => s.awaitingLocation)
  const userPoint = useAiWorkspaceStore((s) => s.userPoint)
  const sample = useAiWorkspaceStore((s) => s.source === 'sample')
  const shareLocation = useAiWorkspaceStore((s) => s.shareLocation)
  const skipLocation = useAiWorkspaceStore((s) => s.skipLocation)
  const pickingArea = useAiWorkspaceStore((s) => s.pickingArea)

  const streaming = workspace.status === 'streaming'
  const lastAssistant = [...messages]
    .reverse()
    .find((m) => m.role === 'assistant')
  const lastUserText = [...messages]
    .reverse()
    .find((m) => m.role === 'user')?.text

  const partsByMessage = useMemo(() => {
    const map = new Map<string, Array<UserPart | UnknownPart>>()
    for (const id of workspace.order) {
      const part = workspace.parts[id]
      if (!part) continue
      map.set(part.messageId, [...(map.get(part.messageId) ?? []), part])
    }
    return map
  }, [workspace.order, workspace.parts])

  const live = useMemo(
    () =>
      Object.entries(workspace.textBuffers).map(([partId, b]) => ({
        partId,
        text: b.text,
      })),
    [workspace.textBuffers],
  )

  const lastId = lastAssistant?.id
  const lastParts = (lastId && partsByMessage.get(lastId)) || []
  const cardCount = lastParts.reduce(
    (n, p) =>
      p.type === 'place_cards'
        ? n +
          (p as Extract<UserPart, { type: 'place_cards' }>).payload.items.length
        : n,
    0,
  )
  const latestCards = lastParts.flatMap((p) =>
    p.type === 'place_cards'
      ? (p as Extract<UserPart, { type: 'place_cards' }>).payload.items
      : [],
  )
  const cardsRef = useRef(latestCards)
  cardsRef.current = latestCards
  const hasMap = lastParts.some((p) => p.type === 'map')
  const nothingFound = lastParts.some(
    (p) =>
      p.type === 'notice' &&
      (p as Extract<UserPart, { type: 'notice' }>).payload.noticeKey ===
        'nothingFound',
  )
  // Rule 5 of the layout table: map by default for 3 or more results, unless the user (or a chip) chose.
  const defaultView =
    workspace.layout === 'map' && cardCount >= 3 ? 'map' : 'list'
  const view = viewOverride ?? defaultView

  const lastIsUser = messages[messages.length - 1]?.role === 'user'
  const followTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Follow the bottom while a run is live (and right after the user sends); never once it has settled.
  const following = streaming || lastIsUser

  // When a run ends, show the START of the answer so it reads notice, text, cards in order.
  // A live run keeps changing the page after its last event (cards and the map lay out, a follow-the-bottom
  // scroll may still be queued), so the scroll is repeated while the content settles, until the person drags.
  const settleUntil = useRef(0)
  const scrollToStart = useCallback(() => {
    const top = lastId ? tops.current.get(lastId) : undefined
    if (top !== undefined)
      scroll.current?.scrollTo({
        y: Math.max(0, top - space.sm),
        animated: !reduced,
      })
  }, [lastId, reduced])
  useEffect(() => {
    if (streaming || workspace.status === 'idle' || !lastId) return
    if (followTimer.current) clearTimeout(followTimer.current)
    followTimer.current = null
    settleUntil.current = Date.now() + SETTLE_MS
    scrollToStart()
  }, [workspace.status, streaming, lastId, scrollToStart])

  // Felt, not seen: a success tap when a run completes.
  const was = useRef(workspace.status)
  useEffect(() => {
    if (was.current === 'streaming' && workspace.status === 'completed')
      haptics.success()
    was.current = workspace.status
  }, [workspace.status])

  // Stable callbacks keep the memoised message and cards from re-rendering on every streamed word.
  const prototype = useCallback(() => toast.show(ai.prototypeToast), [toast])
  const lastText = () =>
    [...useAiWorkspaceStore.getState().messages]
      .reverse()
      .find((m) => m.role === 'user')?.text
  const openArea = useCallback(
    (reason: 'missing' | 'switch') => {
      if (sample) return prototype()
      const text = lastText()
      if (!text) return
      pickingArea(text, reason)
      onPickArea?.()
    },
    [sample, prototype, pickingArea, onPickArea],
  )
  const choose = useCallback(
    (option: ClarificationOption, label: string) => {
      if (sample) {
        if (option.id === 'use_location') send(label, { useLocation: true })
        else if (option.id === 'choose_area') prototype()
        else send(label)
        return
      }
      // The agent asked where the person is: the answer is the same question with the new location.
      if (option.id === 'use_location') void shareLocation()
      else if (option.id === 'pick_area' || option.id === 'choose_area')
        openArea('missing')
      else send(label)
    },
    [sample, send, prototype, shareLocation, openArea],
  )
  const selectPlace = useCallback(
    (placeId: string) => (sample ? prototype() : onOpenPlace?.(placeId)),
    [sample, prototype, onOpenPlace],
  )
  const runAction = useCallback(
    (item: ActionProposalItem) => {
      if (sample) return prototype()
      // Only an action for a place that has a card in the latest answer runs (spec section 17).
      const place = cardsRef.current.find((c) => c.placeId === item.placeId)
      if (place) onRunAction?.(item, place)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sample, prototype, onRunAction],
  )

  // While streaming, follow the bottom at most every 120 ms (one smooth scroll per burst of layout changes).
  const follow = () => {
    if (!following || followTimer.current) return
    followTimer.current = setTimeout(() => {
      followTimer.current = null
      scroll.current?.scrollToEnd({ animated: !reduced })
    }, 120)
  }
  useEffect(
    () => () => {
      if (followTimer.current) clearTimeout(followTimer.current)
    },
    [],
  )

  const followUps: FollowUp[] = []
  if (workspace.status === 'completed') {
    if (cardCount > 1) {
      followUps.push(
        {
          id: 'open',
          label: ai.followup.openNow,
          icon: 'time-outline',
          onPress: () => send(ai.followup.openNow),
        },
        {
          id: 'nearest',
          label: ai.followup.nearest,
          icon: 'navigate-outline',
          onPress: () => send(ai.followup.nearest),
        },
      )
    }
    if (cardCount > 0 && hasMap && view !== 'map')
      followUps.push({
        id: 'map',
        label: ai.followup.map,
        icon: 'map-outline',
        onPress: () => setView('map'),
      })
    if (cardCount > 0 || nothingFound)
      followUps.push({
        id: 'area',
        label: ai.followup.area,
        icon: 'compass-outline',
        onPress: () => openArea('switch'),
      })
  }

  const terminal = workspace.terminal
  const failed = terminal !== null && 'errorKey' in terminal ? terminal : null
  const radarOn =
    streaming && workspace.searchRadiusKm !== null && cardCount === 0

  return (
    <ScrollView
      ref={scroll}
      style={styles.fill}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={() =>
        Date.now() < settleUntil.current ? scrollToStart() : follow()
      }
      onScrollBeginDrag={() => {
        settleUntil.current = 0
      }}
    >
      {messages.length === 0 ? (
        <AiEmptyState onSuggest={(text) => send(text)} />
      ) : null}
      {messages.map((message) => {
        const isLast = message.id === lastAssistant?.id
        return (
          <Animated.View
            key={message.id}
            layout={layout}
            collapsable={false}
            onLayout={(e) =>
              tops.current.set(message.id, e.nativeEvent.layout.y)
            }
            style={styles.message}
          >
            {isLast && radarOn ? (
              <AiRadar radiusKm={workspace.searchRadiusKm} />
            ) : null}
            {isLast && !understandingOnly(workspace.trace) ? (
              <AiAgentTrace
                steps={workspace.trace}
                running={streaming}
                durationMs={workspace.traceDurationMs}
              />
            ) : null}
            <AiMessage
              role={message.role}
              text={message.text}
              parts={partsByMessage.get(message.id)}
              liveText={isLast && streaming ? live : undefined}
              active={isLast && !streaming}
              view={isLast ? view : 'list'}
              userLocation={userPoint}
              onSelectPlace={selectPlace}
              onAction={runAction}
              onChoose={choose}
              onSuggest={(text) => send(text)}
            />
            {isLast ? <AiFollowUps items={followUps} /> : null}
          </Animated.View>
        )
      })}
      {loadingHistory ? (
        <AiStatusLine statusKey="ai.connection.loading" />
      ) : null}
      {sending && !streaming ? (
        <AiStatusLine statusKey="ai.status.understanding" />
      ) : null}
      {streaming && workspace.statusKey && workspace.trace.length === 0 ? (
        <AiStatusLine statusKey={workspace.statusKey} />
      ) : null}
      {connection === 'reconnecting' ? (
        <Text variant="bodySmall" color="ink3" accessibilityLiveRegion="polite">
          {ai.connection.reconnecting}
        </Text>
      ) : null}
      {connection === 'lost' ? (
        <View style={styles.lost}>
          <Text variant="body" color="ink2">
            {ai.connection.lost}
          </Text>
          <AiChip
            label={ai.connection.checkAgain}
            icon="refresh-outline"
            onPress={() => void recover()}
          />
        </View>
      ) : null}
      {awaitingLocation?.reason === 'missing' ? (
        <AiLocationGate
          denied={awaitingLocation.denied}
          onUseMyLocation={() => void shareLocation()}
          onChooseArea={() => openArea('missing')}
          onOpenSettings={() => onOpenSettings?.()}
          onSkip={skipLocation}
        />
      ) : null}
      {failure && !failure.signIn ? (
        <AiErrorState
          errorKey={failure.errorKey}
          retryable={failure.retryable}
          onRetry={failure.retryable ? retry : undefined}
        />
      ) : null}
      {failed ? (
        <AiErrorState
          errorKey={failed.errorKey}
          retryable={failed.retryable}
          onRetry={
            lastUserText
              ? () => (sample ? send(lastUserText) : retry())
              : undefined
          }
        />
      ) : null}
      <View style={styles.end} />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    flexGrow: 1,
    gap: space.xl,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
  },
  message: { gap: space.lg },
  lost: { gap: space.md, alignItems: 'flex-start' },
  end: { height: space.md },
})
