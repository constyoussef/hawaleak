import { RIDER_ACTIVE_STATUSES, type RiderEventType, type RiderTaskView } from '@hawaleak/types'

/** The one next-action for the task's status (the API's allowedNext decides). */
export function nextAction(task: RiderTaskView): RiderEventType | null {
  return task.allowedNext.find((t) => t !== 'FAILED') ?? null
}

/** The rider is still working on it: the run covers the whole screen, no tabs. */
export function isRunActive(task: RiderTaskView | null): boolean {
  return !!task && (RIDER_ACTIVE_STATUSES as readonly string[]).includes(task.status)
}

/** Steps of a run, in order, for "step 2 of 4". */
export const RUN_STEPS = ['ASSIGNED', 'AT_PICKUP', 'PICKED_UP', 'AT_DROPOFF'] as const
