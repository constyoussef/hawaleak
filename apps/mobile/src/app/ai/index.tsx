import { useEffect, useRef } from 'react'
import {
  KeyboardAvoidingView,
  I18nManager,
  Platform,
  StyleSheet,
  View,
} from 'react-native'
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AiComposer } from '@/components/ai/AiComposer'
import { AiWorkspace } from '@/components/ai/AiWorkspace'
import { IconButton, Text } from '@/components/ui'
import { ai } from '@/i18n/ai'
import { useAiWorkspaceStore } from '@/store/useAiWorkspaceStore'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

/** Dev-only prototype of the AI workspace (scripted data, no network). Production builds redirect home. */
export default function AiRoute() {
  if (!__DEV__) return <Redirect href="/" />
  return <AiScreen />
}

function AiScreen() {
  const styles = useThemedStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const running = useAiWorkspaceStore((s) => s.workspace.status === 'streaming')
  const send = useAiWorkspaceStore((s) => s.send)
  const cancel = useAiWorkspaceStore((s) => s.cancel)
  const { q } = useLocalSearchParams<{ q?: string }>()
  const handledQ = useRef<string | undefined>(undefined)

  // Entry points (and screenshots) open /ai?q=...: a new q starts a fresh conversation, once per value.
  useEffect(() => {
    if (!q || handledQ.current === q) return
    handledQ.current = q
    useAiWorkspaceStore.getState().reset()
    send(q)
  }, [q, send])

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + space.xs }]}>
        <View style={styles.side}>
          <IconButton
            icon={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
            accessibilityLabel={ai.back}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
        </View>
        <View style={styles.titleBox}>
          <Text
            variant="sectionHeading"
            accessibilityRole="header"
            numberOfLines={1}
            style={styles.title}
          >
            {ai.title}
          </Text>
          <View style={styles.badge}>
            <Text variant="micro" color="info" dense numberOfLines={1}>
              {ai.sampleBadge}
            </Text>
          </View>
        </View>
        <View style={styles.side} />
      </View>

      <AiWorkspace />

      <View
        style={[styles.composer, { paddingBottom: insets.bottom + space.md }]}
      >
        <AiComposer
          running={running}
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
      paddingHorizontal: space.lg,
      paddingBottom: space.sm,
    },
    side: { width: 44 },
    titleBox: { flex: 1, alignItems: 'center', gap: space.xs },
    title: { textAlign: 'center' },
    badge: {
      alignSelf: 'center',
      paddingHorizontal: space.sm,
      paddingVertical: space.xs,
      borderRadius: radius.pill,
      backgroundColor: t.colors.infoSoft,
    },
    composer: { paddingHorizontal: space.lg, paddingTop: space.sm },
  })
