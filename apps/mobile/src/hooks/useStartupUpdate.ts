import { useEffect, useRef, useState } from 'react'
import * as Updates from 'expo-updates'
import {
  runStartupUpdate,
  updatesUsable,
  type StartupUpdatePhase,
} from '@/lib/startupUpdate'

/** Runs the cold-start OTA check once; `done` means "open the app". */
export function useStartupUpdate(): StartupUpdatePhase {
  const [phase, setPhase] = useState<StartupUpdatePhase>(() =>
    updatesUsable() ? 'checking' : 'done',
  )
  const { isUpdatePending } = Updates.useUpdates()
  const pending = useRef(isUpdatePending)
  pending.current = isUpdatePending
  useEffect(() => {
    if (!updatesUsable()) return
    runStartupUpdate({ isPending: () => pending.current, onPhase: setPhase })
  }, [])
  return phase
}
