import { useState } from 'react'
import { FlatList, I18nManager, StyleSheet, View } from 'react-native'
import { Redirect, useRouter } from 'expo-router'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  SkeletonRow,
  Text,
  useToast,
} from '@/components/ui'
import { ai } from '@/i18n/ai'
import {
  useAiConversations,
  useDeleteAiConversation,
  useDeleteAllAiConversations,
} from '@/hooks/useAiConversations'
import { useAiAccess } from '@/hooks/useAiAccess'
import { useAiWorkspaceStore } from '@/store/useAiWorkspaceStore'
import { space, useThemedStyles, type Theme } from '@/theme'
import type { AiConversation } from '@hawaleak/types'

const when = (c: AiConversation) =>
  new Date(c.lastMessageAt ?? c.updatedAt).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  })

/** "My conversations": the list, open, delete one, delete all (both confirm). Memory only: nothing is stored on the device. */
export default function AiHistoryScreen() {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const toast = useToast()
  const { flagOn, loading, signedIn } = useAiAccess()
  const list = useAiConversations()
  const deleteOne = useDeleteAiConversation()
  const deleteAll = useDeleteAllAiConversations()
  const [target, setTarget] = useState<AiConversation | null>(null)
  const [confirmAll, setConfirmAll] = useState(false)

  if (loading) return <View style={styles.screen} />
  if (!flagOn) return <Redirect href="/" />
  if (!signedIn) return <Redirect href="/ai/sign-in" />

  const items = list.data ?? []
  const startNew = () => {
    useAiWorkspaceStore.getState().reset()
    router.navigate('/ai')
  }
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'))

  return (
    <View style={styles.screen}>
      <ScreenSafeArea>
        <View style={styles.header}>
          <IconButton
            icon={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
            iconSize={24}
            accessibilityLabel={ai.back}
            onPress={back}
          />
          <View style={styles.spacer} />
          <IconButton
            icon="add"
            iconSize={24}
            accessibilityLabel={ai.history.newChat}
            onPress={startNew}
          />
        </View>
        <Text variant="largeHeading" accessibilityRole="header" style={styles.title}>
          {ai.history.title}
        </Text>

        {list.isPending ? (
          <View style={styles.pad}>
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : list.isError ? (
          <ErrorState
            title={ai.history.loadError}
            retryLabel={ai.retry}
            onRetry={() => void list.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon="chatbubbles-outline"
            title={ai.history.empty}
            helper={ai.history.emptyHint}
            action={{ label: ai.history.newChat, onPress: startNew }}
          />
        ) : (
          <FlatList
            data={items}
            keyExtractor={(c) => c.id}
            onEndReached={() => {
              if (list.hasNextPage && !list.isFetchingNextPage)
                void list.fetchNextPage()
            }}
            ListFooterComponent={
              <View style={styles.footer}>
                <Text variant="caption" color="ink2">
                  {ai.history.linked}
                </Text>
                <Button
                  label={ai.history.deleteAll}
                  variant="destructive"
                  onPress={() => setConfirmAll(true)}
                />
              </View>
            }
            renderItem={({ item }) => (
              <ListRow
                title={item.title?.trim() || ai.history.untitled}
                subtitle={when(item)}
                chevron
                onPress={() =>
                  router.navigate({
                    pathname: '/ai',
                    params: { c: item.id, t: String(Date.now()) },
                  })
                }
                trailing={
                  <IconButton
                    icon="trash-outline"
                    iconSize={20}
                    accessibilityLabel={ai.history.delete}
                    onPress={() => setTarget(item)}
                  />
                }
              />
            )}
          />
        )}
      </ScreenSafeArea>

      <ConfirmDialog
        visible={target !== null}
        title={ai.history.deleteTitle}
        message={ai.history.deleteBody}
        confirmLabel={ai.history.confirm}
        cancelLabel={ai.history.cancel}
        destructive
        loading={deleteOne.isPending}
        onCancel={() => setTarget(null)}
        onConfirm={() => {
          if (!target) return
          deleteOne.mutate(target.id, {
            onSuccess: () => toast.show(ai.history.deleted),
            onSettled: () => setTarget(null),
          })
        }}
      />
      <ConfirmDialog
        visible={confirmAll}
        title={ai.history.deleteAllTitle}
        message={ai.history.deleteAllBody}
        confirmLabel={ai.history.confirm}
        cancelLabel={ai.history.cancel}
        destructive
        loading={deleteAll.isPending}
        onCancel={() => setConfirmAll(false)}
        onConfirm={() =>
          deleteAll.mutate(undefined, {
            onSuccess: () => toast.show(ai.history.deleted),
            onSettled: () => setConfirmAll(false),
          })
        }
      />
    </View>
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
    spacer: { flex: 1 },
    title: { paddingHorizontal: space.lg, paddingBottom: space.sm },
    pad: { paddingHorizontal: space.lg },
    footer: { padding: space.xl, gap: space.lg },
  })
