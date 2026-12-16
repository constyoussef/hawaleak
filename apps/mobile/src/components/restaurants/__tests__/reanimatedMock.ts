/* eslint-disable @typescript-eslint/no-require-imports -- loaded lazily inside jest.mock factories */
/**
 * A Reanimated stand-in with what the restaurant screens use (scroll view,
 * scroll handler, interpolate). Use as:
 *   jest.mock('react-native-reanimated', () => require('./reanimatedMock').reanimatedMock())
 */
export function reanimatedMock() {
  const React = require('react')
  const { View, ScrollView } = require('react-native')
  const wrap = (C: unknown) =>
    React.forwardRef((props: object, ref: unknown) => React.createElement(C as never, { ...props, ref }))
  return {
    __esModule: true,
    default: {
      View: wrap(View),
      ScrollView: wrap(ScrollView),
      createAnimatedComponent: (C: unknown) => C,
    },
    Extrapolation: { CLAMP: 'clamp' },
    Easing: { bezier: () => ({}), linear: () => 0 },
    interpolate: () => 0,
    runOnJS: (fn: unknown) => fn,
    useAnimatedScrollHandler: () => undefined,
    useSharedValue: (initial: unknown) => React.useRef({ value: initial }).current,
    useAnimatedStyle: (factory: () => object) => factory(),
    useReducedMotion: () => false,
    withTiming: (to: unknown) => to,
    withSpring: (to: unknown) => to,
    withRepeat: (to: unknown) => to,
    withSequence: (...steps: unknown[]) => steps[steps.length - 1],
  }
}
