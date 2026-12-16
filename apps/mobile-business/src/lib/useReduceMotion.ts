import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'

/** True when the phone asks for less motion; animations then jump to their end. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    let alive = true
    AccessibilityInfo.isReduceMotionEnabled?.()
      ?.then((v) => alive && setReduce(v))
      .catch(() => undefined)
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduce)
    return () => {
      alive = false
      sub?.remove()
    }
  }, [])
  return reduce
}
