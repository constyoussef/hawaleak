import { useEffect, useMemo, useRef } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useToast } from '@/components/ui'
import { ai } from '@/i18n/ai'
import { useAiWorkspaceStore } from '@/store/useAiWorkspaceStore'
import { space, useMotion } from '@/theme'
import type { ClarificationOption, UnknownPart, UserPart } from '@/lib/ai/types'
import { AiEmptyState } from './AiEmptyState'
import { AiErrorState } from './AiErrorState'
import { AiMessage } from './AiMessage'
import { AiStatusLine } from './AiStatusLine'

/** The screen body: the conversation (user bubbles and assistant parts), the status line while a run is live, and the stopped or error row after it. */
export function AiWorkspace() {
  const toast = useToast()
  const { reduced } = useMotion()
  const scroll = useRef<ScrollView>(null)
  /** Top edge of each message inside the scroll content, from onLayout. */
  const tops = useRef(new Map<string, number>())
  const messages = useAiWorkspaceStore((s) => s.messages)
  const workspace = useAiWorkspaceStore((s) => s.workspace)
  const send = useAiWorkspaceStore((s) => s.send)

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
    () => Object.values(workspace.textBuffers).map((b) => b.text),
    [workspace.textBuffers],
  )

  const lastId = lastAssistant?.id
  const lastIsUser = messages[messages.length - 1]?.role === 'user'
  // Follow the bottom while a run is live (and right after the user sends); never once it has settled.
  const following = streaming || lastIsUser

  // When a run ends, show the START of the answer so it reads notice, text, cards in order.
  useEffect(() => {
    if (streaming || workspace.status === 'idle' || !lastId) return
    const top = tops.current.get(lastId)
    if (top !== undefined) scroll.current?.scrollTo({ y: Math.max(0, top - space.sm), animated: !reduced })
  }, [workspace.status, streaming, lastId, reduced])

  const prototype = () => toast.show(ai.prototypeToast)
  const choose = (option: ClarificationOption, label: string) => {
    if (option.id === 'use_location') send(label, { useLocation: true })
    else if (option.id === 'choose_area') prototype()
    else send(label)
  }

  const terminal = workspace.terminal
  const failed = terminal !== null && 'errorKey' in terminal ? terminal : null

  return (
    <ScrollView
      ref={scroll}
      style={styles.fill}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => {
        if (following) scroll.current?.scrollToEnd({ animated: !reduced })
      }}
    >
      {messages.length === 0 ? (
        <AiEmptyState onSuggest={(text) => send(text)} />
      ) : null}
      {messages.map((message) => {
        const isLast = message.id === lastAssistant?.id
        return (
          <View
            key={message.id}
            collapsable={false}
            onLayout={(e) => tops.current.set(message.id, e.nativeEvent.layout.y)}
          >
            <AiMessage
              role={message.role}
              text={message.text}
              parts={partsByMessage.get(message.id)}
              liveText={isLast && streaming ? live : undefined}
              active={isLast && !streaming}
              onSelectPlace={prototype}
              onAction={prototype}
              onChoose={choose}
            />
          </View>
        )
      })}
      {streaming && workspace.statusKey ? (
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
  end: { height: space.md },
})
