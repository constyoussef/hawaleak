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
import { useDeliveryStrings } from '@/i18n/delivery'
import { applyQueue, useRiderStore } from '@/store/useRiderStore'
import { space, useTheme } from '@/theme'

/** A dot and a word: online is a filled dot, off duty is hollow (never colour alone). */
function StatusPill({ online }: { online: boolean }) {
  const { colors } = useTheme()
  const s = useDeliveryStrings()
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
        {online ? s.statusOnline : s.statusOffline}
      </AppText>
    </View>
  )
}

function Loading() {
  const s = useDeliveryStrings()
  return (
    <Surface style={{ gap: space.lg }} accessibilityLabel={s.loading}>
      <Skeleton height={28} width="60%" />
      <Skeleton height={56} />
      <Skeleton height={20} width="80%" />
    </Surface>
  )
}

export default function HomeScreen() {
  const s = useDeliveryStrings()
  const loaded = useRiderStore((st) => st.loaded)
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
            label={available ? s.goOffline : s.goOnline}
            variant={available ? 'secondary' : 'primary'}
            onPress={() => void setAvailable(!available)}
          />
        ) : finished ? (
          <Button label={s.dismiss} onPress={() => void onRefresh()} />
        ) : null
      }
    >
      {notice ? <Banner text={notice} dismissLabel={s.dismiss} onDismiss={dismiss} /> : null}
      {queued > 0 ? <Banner kind="warn" text={s.queuedBanner({ n: queued })} /> : null}
      {availabilityError ? <Banner kind="danger" text={s.availabilityFailed} /> : null}

      {!loaded && !profile ? (
        <Loading />
      ) : !profile ? (
        <View style={{ gap: space.lg }}>
          <EmptyState icon="cloud-offline-outline" title={s.homeLoadFailed} note={s.homeLoadFailedHint} />
          <Button label={s.retry} variant="secondary" onPress={() => void onRefresh()} />
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Image source={require('../../../assets/icon.png')} accessibilityIgnoresInvertColors style={{ width: 44, height: 44, borderRadius: 12 }} />
              <View style={{ flex: 1 }}>
                <AppText variant="caption" tone="ink2">
                  {s.greeting}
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
                title={finished.status === 'DELIVERED' ? s.doneTitle : s.doneFailedTitle}
                note={finished.status === 'DELIVERED' ? s.taskDone : s.taskFailed}
              />
            </View>
          ) : profile.status === 'SUSPENDED' ? (
            <EmptyState icon="lock-closed-outline" title={s.suspendedTitle} note={s.suspendedHint} />
          ) : profile.status === 'PENDING' ? (
            <EmptyState icon="hourglass-outline" title={s.pendingTitle} note={s.pendingHint} />
          ) : (
            <View style={{ flex: 1, gap: space.xl }}>
              <View style={{ gap: space.md }}>
                <HeroTitle
                  lead={available ? s.heroOnLead : s.heroOffLead}
                  accent={available ? s.heroOnAccent : s.heroOffAccent}
                />
                <AppText variant="bodyLarge" tone="ink2">
                  {available ? s.onlineHint : s.offDutyHint}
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
  const s = useDeliveryStrings()
  return (
    <View style={{ position: 'absolute', top: 0, start: 0, end: 0, padding: space.lg, paddingTop: space.giant }}>
      <Banner text={text} dismissLabel={s.dismiss} onDismiss={onDismiss} />
    </View>
  )
}
