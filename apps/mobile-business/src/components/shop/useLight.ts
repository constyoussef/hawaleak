import { useEffect, useRef } from 'react'
import { Animated, Easing } from 'react-native'
import { useReduceMotion } from '@/lib/useReduceMotion'

/** 0 (dim) to 1 (lit). Eases over 450 ms; with Reduce Motion it jumps (the words still change). */
export function useLight(lit: boolean): Animated.Value {
  const reduce = useReduceMotion()
  const value = useRef(new Animated.Value(lit ? 1 : 0)).current
  useEffect(() => {
    if (reduce) {
      value.setValue(lit ? 1 : 0)
      return
    }
    const run = Animated.timing(value, {
      toValue: lit ? 1 : 0,
      duration: 450,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    })
    run.start()
    return () => run.stop()
  }, [lit, reduce, value])
  return value
}
