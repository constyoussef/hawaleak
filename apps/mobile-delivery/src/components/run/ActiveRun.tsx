import { useState } from 'react'
import { View } from 'react-native'
import type { RiderTaskView } from '@hawaleak/types'
import { AppText, Banner, Button, RouteLine, Screen, SlideToConfirm, Surface } from '@/components/ui'
import { callNumber, openDirections } from '@/lib/maps'
import { nextAction, RUN_STEPS } from '@/lib/run'
import { useDeliveryStrings } from '@/i18n/delivery'
import { useRiderStore } from '@/store/useRiderStore'
import { space, useTheme } from '@/theme'
import { ProblemReport } from './ProblemReport'

/** Steps that cannot be undone are a slide (with a plain button beside it). */
const SLIDES = new Set(['PICKED_UP', 'DELIVERED'])

function StepDots({ status }: { status: string }) {
  const { colors } = useTheme()
  const s = useDeliveryStrings()
  const at = Math.max(0, RUN_STEPS.findIndex((st) => st === status))
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <View style={{ flexDirection: 'row', gap: space.xs }}>
        {RUN_STEPS.map((st, i) => (
          <View
            key={st}
            style={{
              width: i === at ? 32 : 14,
              height: 14,
              borderRadius: 7,
              backgroundColor: i <= at ? colors.brand : colors.surface3,
            }}
          />
        ))}
      </View>
      <AppText variant="headline" tone="ink2">
        {s.runStep({ n: at + 1, total: RUN_STEPS.length })}
      </AppText>
    </View>
  )
}

/** The whole screen while a run is on: route line, one action at the bottom. */
export function ActiveRun({ task, pending }: { task: RiderTaskView; pending: boolean }) {
  const s = useDeliveryStrings()
  const act = useRiderStore((st) => st.act)
  const [problem, setProblem] = useState(false)
  const action = nextAction(task)
  const canFail = task.allowedNext.includes('FAILED')
  const place = task.pickup.nameAr || task.pickup.name
  const pickedUp = task.status === 'PICKED_UP' || task.status === 'AT_DROPOFF'
  const hints = {
    ASSIGNED: s.runHintAssigned,
    AT_PICKUP: s.runHintAtPickup,
    PICKED_UP: s.runHintPickedUp,
    AT_DROPOFF: s.runHintAtDropoff,
  } as const
  const hint = hints[task.status as keyof typeof hints]

  if (problem) {
    return (
      <ProblemReport
        onCancel={() => setProblem(false)}
        onSend={(reason) => {
          setProblem(false)
          void act('FAILED', reason)
        }}
      />
    )
  }

  const footer = (
    <>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        {task.pickup.phone ? (
          <View style={{ flex: 1 }}>
            <Button
              label={task.pickup.phone}
              a11yLabel={s.call}
              icon="call"
              variant="secondary"
              onPress={() => void callNumber(task.pickup.phone!)}
            />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Button label={s.openMap} icon="navigate" variant="secondary" onPress={() => void openDirections(task)} />
        </View>
      </View>
      {action && SLIDES.has(action) ? (
        <>
          <SlideToConfirm label={s.actionLabel[action]} onConfirm={() => void act(action)} />
          <Button label={s.slideHint} a11yLabel={s.actionLabel[action]} variant="text" onPress={() => void act(action)} />
        </>
      ) : action ? (
        <Button label={s.actionLabel[action]} onPress={() => void act(action)} />
      ) : null}
      {canFail ? <Button label={s.actionLabel.FAILED} variant="danger" onPress={() => setProblem(true)} /> : null}
    </>
  )

  return (
    <Screen footer={footer}>
      <View style={{ gap: space.sm }}>
        <StepDots status={task.status} />
        {hint ? <AppText variant="display" accessibilityRole="header">{hint}</AppText> : null}
      </View>
      {pending ? <Banner kind="warn" text={s.pending} /> : null}
      <Surface style={{ padding: space.xl, flex: 1, justifyContent: 'center' }}>
        <RouteLine
          large
          mode={pending ? 'dashed' : 'solid'}
          stops={[
            {
              kind: 'pickup',
              caption: s.pickup,
              title: place,
              lines: task.pickup.address ? [task.pickup.address] : undefined,
              done: pickedUp,
            },
            { kind: 'dropoff', caption: s.dropoff, title: task.dropoff.label, dim: !pickedUp },
          ]}
        />
      </Surface>
    </Screen>
  )
}
