import { useCallback, useEffect, useRef } from 'react'
import {
  AppState,
  I18nManager,
  KeyboardAvoidingView,
  Linking,
  Platform,
  StyleSheet,
  View,
} from 'react-native'
import {
  Redirect,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AiComposer } from '@/components/ai/AiComposer'
import { AiWorkspace } from '@/components/ai/AiWorkspace'
import { IconButton, Text } from '@/components/ui'
import { ai } from '@/i18n/ai'
import { useAiAccess } from '@/hooks/useAiAccess'
import { aiKeys } from '@/hooks/useAiConversations'
import { callPlace, whatsappPlace } from '@/lib/contact'
import { openDirections } from '@/lib/directions'
import type { ActionProposalItem, PlaceCardItem } from '@/lib/ai/types'
import { useAiWorkspaceStore } from '@/store/useAiWorkspaceStore'
import { useSavedStore } from '@/store/useSavedStore'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

/** How long the app may sit in the background before the stream is closed (the notification shade must not count). */
const BACKGROUND_GRACE_MS = 5000

/**
 * The AI workspace. `?q=` starts a fresh conversation with that text, `?c=`
 * opens one from history, `?sample=1` (dev builds only) uses the scripted
 * sample data. Away when the assistant is off; the sign-in sheet when signed out.
 */
export default function AiRoute() {
  const { flagOn, loading, signedIn } = useAiAccess()
  const { q, sample } = useLocalSearchParams<{ q?: string; sample?: string }>()
  const sampleOnly = __DEV__ && sample === '1'
  if (sampleOnly) return <AiScreen sampleOnly />
  if (loading) return <View style={styles.blank} />
  if (!flagOn) return <Redirect href="/" />
  if (!signedIn)
    return (
      <Redirect
        href={{ pathname: '/ai/sign-in', params: q ? { q } : undefined }}
      />
    )
  return <AiScreen />
}

function AiScreen({ sampleOnly = false }: { sampleOnly?: boolean }) {
  const styles = useThemedStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const client = useQueryClient()
  const running = useAiWorkspaceStore((s) => s.workspace.status === 'streaming')
  const sending = useAiWorkspaceStore((s) => s.sending)
  const status = useAiWorkspaceStore((s) => s.workspace.status)
  const source = useAiWorkspaceStore((s) => s.source)
  const send = useAiWorkspaceStore((s) => s.send)
  const cancel = useAiWorkspaceStore((s) => s.cancel)
  const { q, c, t } = useLocalSearchParams<{
    q?: string
    c?: string
    t?: string
  }>()
  const handled = useRef<string | undefined>(undefined)

  // Sample data is a dev-only mode: it never survives into the real screen.
  useEffect(() => {
    if (__DEV__ && sampleOnly)
      useAiWorkspaceStore.getState().setSource('sample')
    else if (useAiWorkspaceStore.getState().source === 'sample' && !__DEV__)
      useAiWorkspaceStore.getState().setSource('live')
  }, [sampleOnly])

  // Entry points (and screenshots) open /ai?q=...; history opens /ai?c=...: a new value starts fresh, once.
  useEffect(() => {
    const key = c ? `c:${c}:${t ?? ''}` : q ? `q:${q}` : undefined
    if (!key || handled.current === key) return
    handled.current = key
    const store = useAiWorkspaceStore.getState()
    if (c) void store.openConversation(c)
    else if (q) {
      store.reset()
      send(q)
    }
  }, [q, c, t, send])

  // The stream follows the screen: closed (never cancelled) when it goes, re-attached when it comes back.
  useEffect(() => {
    useAiWorkspaceStore.getState().resumeIfNeeded()
    let timer: ReturnType<typeof setTimeout> | null = null
    const sub = AppState.addEventListener('change', (next) => {
      if (timer) clearTimeout(timer)
      timer = null
      if (next === 'active') useAiWorkspaceStore.getState().resumeIfNeeded()
      else
        timer = setTimeout(
          () => useAiWorkspaceStore.getState().suspend(),
          BACKGROUND_GRACE_MS,
        )
    })
    return () => {
      if (timer) clearTimeout(timer)
      sub.remove()
      useAiWorkspaceStore.getState().suspend()
    }
  }, [])

  // Back from the area picker: carry on with the held words.
  useFocusEffect(
    useCallback(() => {
      useAiWorkspaceStore.getState().continueAfterArea()
    }, []),
  )

  // A finished run changes the list (activity time, title).
  useEffect(() => {
    if (
      status === 'completed' ||
      status === 'failed' ||
      status === 'cancelled' ||
      status === 'interrupted'
    )
      void client.invalidateQueries({ queryKey: aiKeys.conversations })
  }, [status, client])

  const runAction = useCallback(
    (item: ActionProposalItem, place: PlaceCardItem) => {
      switch (item.action) {
        case 'open_place':
          router.push(`/place/${place.placeId}`)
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
          if (place.phone) void callPlace(place.phone, place.placeId)
          break
        case 'whatsapp':
          if (place.whatsapp ?? place.phone)
            void whatsappPlace((place.whatsapp ?? place.phone)!, place.placeId)
          break
        case 'save_place':
          useSavedStore.getState().setSaved(place.placeId, true)
          break
      }
    },
    [router],
  )

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + space.xs }]}>
        <IconButton
          icon={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
          iconSize={24}
          accessibilityLabel={ai.back}
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace('/')
          }
        />
        <Text
          variant="sectionHeading"
          accessibilityRole="header"
          numberOfLines={1}
          style={styles.title}
        >
          {ai.title}
        </Text>
        {__DEV__ ? (
          <View style={styles.badge}>
            <Text
              variant="micro"
              color="ink2"
              dense
              numberOfLines={1}
              onPress={() =>
                useAiWorkspaceStore
                  .getState()
                  .setSource(source === 'sample' ? 'live' : 'sample')
              }
            >
              {source === 'sample' ? ai.sampleBadge : 'live'}
            </Text>
          </View>
        ) : null}
        {sampleOnly ? null : (
          <>
            <IconButton
              icon="add"
              iconSize={24}
              accessibilityLabel={ai.history.newChat}
              onPress={() => useAiWorkspaceStore.getState().reset()}
            />
            <IconButton
              icon="time-outline"
              iconSize={22}
              accessibilityLabel={ai.history.open}
              onPress={() => router.push('/ai/history')}
            />
          </>
        )}
      </View>

      <AiWorkspace
        onOpenPlace={(id) => router.push(`/place/${id}`)}
        onRunAction={runAction}
        onPickArea={() => router.push('/areas')}
        onOpenSettings={() => void Linking.openSettings()}
      />

      <View
        style={[styles.composer, { paddingBottom: insets.bottom + space.md }]}
      >
        <AiComposer
          running={running}
          busy={sending}
          onSend={(text) => send(text)}
          onStop={cancel}
        />
      </View>
    </KeyboardAvoidingView>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.md,
      paddingBottom: space.sm,
    },
    title: { flex: 1 },
    badge: {
      alignSelf: 'center',
      paddingHorizontal: space.sm,
      paddingVertical: space.xs,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface2,
    },
    composer: {
      paddingHorizontal: space.lg,
      paddingTop: space.sm,
      backgroundColor: t.colors.canvas,
    },
  })

const styles = StyleSheet.create({ blank: { flex: 1 } })
