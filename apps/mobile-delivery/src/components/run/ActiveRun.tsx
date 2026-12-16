import { useState } from 'react'
import { View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { RiderTaskView } from '@hawaleak/types'
import { AppText, Banner, Button, RouteLine, Screen, SlideToConfirm } from '@/components/ui'
import { callNumber, openDirections } from '@/lib/maps'
import { nextAction, RUN_STEPS } from '@/lib/run'
import { ACTION_LABEL, STR } from '@/lib/strings'
import { useRiderStore } from '@/store/useRiderStore'
import { radius, space, useTheme } from '@/theme'
import { ProblemReport } from './ProblemReport'

const HINT = {
  ASSIGNED: STR.runHintAssigned,
  AT_PICKUP: STR.runHintAtPickup,
  PICKED_UP: STR.runHintPickedUp,
  AT_DROPOFF: STR.runHintAtDropoff,
} as const

/** Steps that cannot be undone are a slide (with a plain button beside it). */
const SLIDES = new Set(['PICKED_UP', 'DELIVERED'])

/** A pill that says where the rider is: "الخطوة 2 من 4", as dots and words. */
function StepDots({ status }: { status: string }) {
  const { colors } = useTheme()
  const at = Math.max(0, RUN_STEPS.findIndex((s) => s === status))
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <View style={{ flexDirection: 'row', gap: space.xs }}>
        {RUN_STEPS.map((s, i) => (
          <View
            key={s}
            style={{
              width: i === at ? 22 : 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: i <= at ? colors.brand : colors.surface3,
            }}
          />
        ))}
      </View>
      <AppText variant="label" tone="ink2">
        {STR.runStep(at + 1, RUN_STEPS.length)}
      </AppText>
    </View>
  )
}

/** The whole screen while a run is on: route line, one action at the bottom. */
export function ActiveRun({ task, pending }: { task: RiderTaskView; pending: boolean }) {
  const { colors } = useTheme()
  const act = useRiderStore((s) => s.act)
  const [problem, setProblem] = useState(false)
  const action = nextAction(task)
  const canFail = task.allowedNext.includes('FAILED')
  const place = task.pickup.nameAr || task.pickup.name
  const pickedUp = task.status === 'PICKED_UP' || task.status === 'AT_DROPOFF'
  const hint = HINT[task.status as keyof typeof HINT]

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
      {action && SLIDES.has(action) ? (
        <>
          <SlideToConfirm label={ACTION_LABEL[action]} onConfirm={() => void act(action)} />
          <Button label={STR.slideHint} a11yLabel={ACTION_LABEL[action]} variant="text" onPress={() => void act(action)} />
        </>
      ) : action ? (
        <Button label={ACTION_LABEL[action]} onPress={() => void act(action)} />
      ) : null}
      {canFail ? <Button label={ACTION_LABEL.FAILED} variant="danger" onPress={() => setProblem(true)} /> : null}
    </>
  )

  return (
    <Screen footer={footer}>
      <View style={{ gap: space.sm }}>
        <StepDots status={task.status} />
        {hint ? <AppText variant="heading">{hint}</AppText> : null}
      </View>
      {pending ? <Banner kind="warn" text={STR.pending} /> : null}
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: colors.separator,
          padding: space.xl,
        }}
      >
        <RouteLine
          mode={pending ? 'dashed' : 'solid'}
          stops={[
            {
              kind: 'pickup',
              caption: STR.pickup,
              title: place,
              lines: task.pickup.address ? [task.pickup.address] : undefined,
              done: pickedUp,
              children: task.pickup.phone ? (
                <View style={{ alignItems: 'flex-start', paddingTop: space.sm }}>
                  <Button
                    label={task.pickup.phone}
                    a11yLabel={STR.call}
                    variant="secondary"
                    onPress={() => void callNumber(task.pickup.phone!)}
                  />
                </View>
              ) : undefined,
            },
            { kind: 'dropoff', caption: STR.dropoff, title: task.dropoff.label, dim: !pickedUp },
          ]}
        />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Ionicons name="navigate" size={22} color={colors.brandText} />
        <View style={{ flex: 1 }}>
          <Button label={STR.openMap} variant="secondary" onPress={() => void openDirections(task)} />
        </View>
      </View>
    </Screen>
  )
}
