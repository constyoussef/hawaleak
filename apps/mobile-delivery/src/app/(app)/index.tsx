import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import type { RiderEventType, RiderTaskView } from '@hawaleak/types'
import { AppText, Button, EmptyState, Screen, Surface, TextField, Toggle } from '@/components/ui'
import { callNumber, openDirections } from '@/lib/maps'
import { ACTION_LABEL, STR } from '@/lib/strings'
import { applyQueue, useRiderStore } from '@/store/useRiderStore'
import { radius, space, useTheme } from '@/theme'

/** The one next-action button for the task's status (the API's allowedNext decides). */
export function nextAction(task: RiderTaskView): RiderEventType | null {
  return task.allowedNext.find((t) => t !== 'FAILED') ?? null
}

function ProblemSheet({ onSend, onCancel }: { onSend: (reason: string) => void; onCancel: () => void }) {
  const [reason, setReason] = useState('')
  const ok = reason.trim().length >= 3
  return (
    <Surface style={{ gap: space.md }} accessibilityLabel={STR.problemTitle}>
      <AppText variant="headline">{STR.problemTitle}</AppText>
      <AppText variant="bodySmall" tone="ink2">
        {STR.problemHint}
      </AppText>
      <TextField label={STR.reasonLabel} value={reason} onChangeText={setReason} multiline maxLength={500} />
      {!ok && reason.length > 0 ? (
        <AppText variant="caption" tone="danger">
          {STR.reasonTooShort}
        </AppText>
      ) : null}
      <Button label={STR.send} disabled={!ok} onPress={() => onSend(reason.trim())} />
      <Button label={STR.cancel} variant="secondary" onPress={onCancel} />
    </Surface>
  )
}

function TaskCard({ task, pending }: { task: RiderTaskView; pending: boolean }) {
  const act = useRiderStore((s) => s.act)
  const [problem, setProblem] = useState(false)
  const action = nextAction(task)
  const canFail = task.allowedNext.includes('FAILED')
  const finished = task.status === 'DELIVERED' || task.status === 'FAILED'
  const place = task.pickup.nameAr || task.pickup.name
  return (
    <Surface style={{ gap: space.md }}>
      <View style={{ gap: space.xs }}>
        <AppText variant="caption" tone="ink3">
          {STR.pickup}
        </AppText>
        <AppText variant="headline">{place}</AppText>
        {task.pickup.address ? (
          <AppText variant="bodySmall" tone="ink2">
            {task.pickup.address}
          </AppText>
        ) : null}
        {task.pickup.phone ? (
          <Pressable accessibilityRole="link" accessibilityLabel={STR.call} onPress={() => void callNumber(task.pickup.phone!)}>
            <AppText variant="label" tone="brand">
              {task.pickup.phone}
            </AppText>
          </Pressable>
        ) : null}
      </View>
      <View style={{ gap: space.xs }}>
        <AppText variant="caption" tone="ink3">
          {STR.dropoff}
        </AppText>
        <AppText variant="headline">{task.dropoff.label}</AppText>
      </View>
      {finished ? (
        <AppText variant="label" tone="brand">
          {task.status === 'DELIVERED' ? STR.taskDone : STR.taskFailed}
        </AppText>
      ) : (
        <Button label={STR.openMap} variant="secondary" onPress={() => void openDirections(task)} />
      )}
      {pending ? (
        <AppText variant="caption" tone="ink2" accessibilityRole="alert">
          {STR.pending}
        </AppText>
      ) : null}
      {problem ? (
        <ProblemSheet
          onCancel={() => setProblem(false)}
          onSend={(reason) => {
            setProblem(false)
            void act('FAILED', reason)
          }}
        />
      ) : (
        <>
          {action ? <Button label={ACTION_LABEL[action]} onPress={() => void act(action)} /> : null}
          {canFail ? <Button label={ACTION_LABEL.FAILED} variant="secondary" onPress={() => setProblem(true)} /> : null}
        </>
      )}
    </Surface>
  )
}

export default function HomeScreen() {
  const { colors } = useTheme()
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

  return (
    <Screen onRefresh={onRefresh} refreshing={refreshing}>
      {notice ? (
        <Pressable
          accessibilityRole="alert"
          accessibilityLabel={notice}
          onPress={dismiss}
          style={{ backgroundColor: colors.surface2, borderRadius: radius.md, padding: space.lg, gap: space.xs }}
        >
          <AppText variant="bodySmall">{notice}</AppText>
          <AppText variant="caption" tone="ink3">
            {STR.dismiss}
          </AppText>
        </Pressable>
      ) : null}
      <Surface style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
        <View style={{ flex: 1, gap: space.xs }}>
          <AppText variant="headline">{STR.available}</AppText>
          {availabilityError ? (
            <AppText variant="caption" tone="danger" accessibilityRole="alert">
              {STR.availabilityFailed}
            </AppText>
          ) : null}
        </View>
        <Toggle
          label={STR.available}
          value={profile?.available ?? false}
          disabled={!profile}
          onValueChange={(v) => void setAvailable(v)}
        />
      </Surface>
      <View style={{ gap: space.sm }}>
        <AppText variant="sectionHeading">{STR.currentTask}</AppText>
        {task ? (
          <TaskCard task={task} pending={queued > 0} />
        ) : (
          <Surface>
            <EmptyState icon="bicycle-outline" title={STR.noTask} note={STR.noTaskHint} />
          </Surface>
        )}
      </View>
    </Screen>
  )
}
