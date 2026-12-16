import { useCallback, useEffect, useMemo, useRef } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useToast } from '@/components/ui'
import { ai } from '@/i18n/ai'
import { haptics } from '@/lib/haptics'
import { useAiWorkspaceStore } from '@/store/useAiWorkspaceStore'
import { space, useMotion } from '@/theme'
import type { ClarificationOption, UnknownPart, UserPart } from '@/lib/ai/types'
import { AiAgentTrace } from './AiAgentTrace'
import { AiEmptyState } from './AiEmptyState'
import { AiErrorState } from './AiErrorState'
import { AiFollowUps, type FollowUp } from './AiFollowUps'
import { AiMessage } from './AiMessage'
import { AiRadar } from './AiRadar'
import { AiStatusLine } from './AiStatusLine'
import { useAiMotion } from './motion'

/** The screen body: the conversation, the live trace and radar while a run streams, the follow-up chips after it. */
export function AiWorkspace() {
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
  // Follow the bottom while a run is live (and right after the user sends); never once it has settled.
  const following = streaming || lastIsUser

  // When a run ends, show the START of the answer so it reads notice, text, cards in order.
  useEffect(() => {
    if (streaming || workspace.status === 'idle' || !lastId) return
    const top = tops.current.get(lastId)
    if (top !== undefined)
      scroll.current?.scrollTo({
        y: Math.max(0, top - space.sm),
        animated: !reduced,
      })
  }, [workspace.status, streaming, lastId, reduced])

  // Felt, not seen: a success tap when a run completes.
  const was = useRef(workspace.status)
  useEffect(() => {
    if (was.current === 'streaming' && workspace.status === 'completed')
      haptics.success()
    was.current = workspace.status
  }, [workspace.status])

  // Stable callbacks keep the memoised message and cards from re-rendering on every streamed word.
  const prototype = useCallback(() => toast.show(ai.prototypeToast), [toast])
  const choose = useCallback(
    (option: ClarificationOption, label: string) => {
      if (option.id === 'use_location') send(label, { useLocation: true })
      else if (option.id === 'choose_area') prototype()
      else send(label)
    },
    [send, prototype],
  )

  // While streaming, follow the bottom at most every 120 ms (one smooth scroll per burst of layout changes).
  const followTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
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
        onPress: prototype,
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
      onContentSizeChange={follow}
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
            {isLast ? (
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
              onSelectPlace={prototype}
              onAction={prototype}
              onChoose={choose}
            />
            {isLast ? <AiFollowUps items={followUps} /> : null}
          </Animated.View>
        )
      })}
      {streaming && workspace.statusKey && workspace.trace.length === 0 ? (
        <AiStatusLine statusKey={workspace.statusKey} />
      ) : null}
      {failed ? (
        <AiErrorState
          errorKey={failed.errorKey}
          retryable={failed.retryable}
          onRetry={lastUserText ? () => send(lastUserText) : undefined}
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
  end: { height: space.md },
})
