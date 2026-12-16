import { useMemo, useState } from 'react'
import { Image, View } from 'react-native'
import { ActiveRun } from '@/components/run/ActiveRun'
import {
  AppText,
  Banner,
  Button,
  EmptyState,
  HeroTitle,
  RouteHero,
  Screen,
  Skeleton,
  Surface,
} from '@/components/ui'
import { isRunActive } from '@/lib/run'
import { STR } from '@/lib/strings'
import { applyQueue, useRiderStore } from '@/store/useRiderStore'
import { space, useTheme } from '@/theme'

/** A dot and a word: online is a filled dot, off duty is hollow (never colour alone). */
function StatusPill({ online }: { online: boolean }) {
  const { colors } = useTheme()
  const tint = online ? colors.open : colors.ink3
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        paddingHorizontal: space.md,
        minHeight: 36,
        borderRadius: 18,
        borderWidth: 2,
        borderColor: tint,
      }}
    >
      <View
        style={{
          width: 12,
          height: 12,
          borderRadius: 6,
          backgroundColor: online ? tint : 'transparent',
          borderWidth: 2,
          borderColor: tint,
        }}
      />
      <AppText variant="label" style={{ color: tint }}>
        {online ? STR.statusOnline : STR.statusOffline}
      </AppText>
    </View>
  )
}

function Loading() {
  return (
    <Surface style={{ gap: space.lg }} accessibilityLabel={STR.loading}>
      <Skeleton height={28} width="60%" />
      <Skeleton height={56} />
      <Skeleton height={20} width="80%" />
    </Surface>
  )
}

export default function HomeScreen() {
  const loaded = useRiderStore((s) => s.loaded)
  const profile = useRiderStore((s) => s.profile)
  const serverTask = useRiderStore((s) => s.serverTask)
  const queue = useRiderStore((s) => s.queue)
  const task = useMemo(() => applyQueue(serverTask, queue), [serverTask, queue])
  const queued = queue.length
  const notice = useRiderStore((s) => s.notice)
  const availabilityError = useRiderStore((s) => s.availabilityError)
  const setAvailable = useRiderStore((s) => s.setAvailable)
  const dismiss = useRiderStore((s) => s.dismissNotice)
  const refresh = useRiderStore((s) => s.refresh)
  const [refreshing, setRefreshing] = useState(false)

  const onRefresh = async () => {
    setRefreshing(true)
    try {
      await refresh()
    } finally {
      setRefreshing(false)
    }
  }

  // A run in progress takes the whole screen (the tab bar hides in the layout).
  if (task && isRunActive(task)) {
    return (
      <>
        <ActiveRun task={task} pending={queued > 0} />
        {notice ? <NoticeOverlay text={notice} onDismiss={dismiss} /> : null}
      </>
    )
  }

  const finished = task && (task.status === 'DELIVERED' || task.status === 'FAILED') ? task : null
  const available = profile?.available ?? false

  return (
    <Screen
      onRefresh={onRefresh}
      refreshing={refreshing}
      footer={
        profile && profile.status === 'ACTIVE' && !finished ? (
          <Button
            label={available ? STR.goOffline : STR.goOnline}
            variant={available ? 'secondary' : 'primary'}
            onPress={() => void setAvailable(!available)}
          />
        ) : finished ? (
          <Button label={STR.dismiss} onPress={() => void onRefresh()} />
        ) : null
      }
    >
      {notice ? <Banner text={notice} dismissLabel={STR.dismiss} onDismiss={dismiss} /> : null}
      {queued > 0 ? <Banner kind="warn" text={STR.queuedBanner(queued)} /> : null}
      {availabilityError ? <Banner kind="danger" text={STR.availabilityFailed} /> : null}

      {!loaded && !profile ? (
        <Loading />
      ) : !profile ? (
        <View style={{ gap: space.lg }}>
          <EmptyState icon="cloud-offline-outline" title={STR.homeLoadFailed} note={STR.homeLoadFailedHint} />
          <Button label={STR.retry} variant="secondary" onPress={() => void onRefresh()} />
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Image source={require('../../../assets/icon.png')} accessibilityIgnoresInvertColors style={{ width: 44, height: 44, borderRadius: 12 }} />
              <View style={{ flex: 1 }}>
                <AppText variant="caption" tone="ink2">
                  {STR.greeting}
                </AppText>
                <AppText variant="headline" numberOfLines={1}>
                  {profile.displayName}
                </AppText>
              </View>
            </View>
            {profile.status === 'ACTIVE' ? <StatusPill online={available} /> : null}
          </View>

          {finished ? (
            <View style={{ flex: 1, justifyContent: 'center' }}>
              <EmptyState
                icon={finished.status === 'DELIVERED' ? 'checkmark-circle-outline' : 'alert-circle-outline'}
                title={finished.status === 'DELIVERED' ? STR.doneTitle : STR.doneFailedTitle}
                note={finished.status === 'DELIVERED' ? STR.taskDone : STR.taskFailed}
              />
            </View>
          ) : profile.status === 'SUSPENDED' ? (
            <EmptyState icon="lock-closed-outline" title={STR.suspendedTitle} note={STR.suspendedHint} />
          ) : profile.status === 'PENDING' ? (
            <EmptyState icon="hourglass-outline" title={STR.pendingTitle} note={STR.pendingHint} />
          ) : (
            <View style={{ flex: 1, gap: space.xl }}>
              <View style={{ gap: space.md }}>
                <HeroTitle
                  lead={available ? STR.heroOnLead : STR.heroOffLead}
                  accent={available ? STR.heroOnAccent : STR.heroOffAccent}
                />
                <AppText variant="bodyLarge" tone="ink2">
                  {available ? STR.onlineHint : STR.offDutyHint}
                </AppText>
              </View>
              <RouteHero mode={queued > 0 ? 'dashed' : available ? 'breathing' : 'dashed'} />
            </View>
          )}
        </>
      )}
    </Screen>
  )
}

/** A notice over a run screen (a 409 or a dropped event), tap to dismiss. */
function NoticeOverlay({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  return (
    <View style={{ position: 'absolute', top: 0, start: 0, end: 0, padding: space.lg, paddingTop: space.giant }}>
      <Banner text={text} dismissLabel={STR.dismiss} onDismiss={onDismiss} />
    </View>
  )
}
