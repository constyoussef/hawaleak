// Native modules that don't exist under Jest.
// Reanimated 4's own mock still loads react-native-worklets' native module, so use a minimal stand-in.
jest.mock('react-native-reanimated', () => {
  const React = require('react')
  const { View } = require('react-native')
  const AnimatedView = React.forwardRef((props, ref) =>
    React.createElement(View, { ...props, ref }),
  )
  // Entering / exiting / layout builders: chainable no-ops (the AI workspace uses them).
  const builder = () => {
    const b = {}
    for (const m of ['springify', 'delay', 'duration', 'damping', 'stiffness', 'mass', 'easing', 'reduceMotion', 'build', 'dampingRatio'])
      b[m] = () => b
    return b
  }
  return {
    __esModule: true,
    default: { View: AnimatedView, createAnimatedComponent: (C) => C },
    Easing: { bezier: () => ({}), linear: () => 0, cubic: () => 0, quad: () => 0, out: (f) => f, inOut: (f) => f },
    useSharedValue: (initial) => React.useRef({ value: initial }).current,
    useAnimatedStyle: (factory) => factory(),
    useAnimatedProps: (factory) => factory(),
    useReducedMotion: jest.fn(() => false),
    withTiming: (to) => to,
    withSpring: (to) => to,
    withRepeat: (to) => to,
    withSequence: (...steps) => steps[steps.length - 1],
    withDelay: (_delay, to) => to,
    cancelAnimation: () => {},
    FadeIn: builder(),
    FadeInDown: builder(),
    FadeInUp: builder(),
    FadeOut: builder(),
    ZoomIn: builder(),
    LinearTransition: builder(),
  }
})
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

// Categories come from GET /categories (M1.2). Component tests get the six
// built-ins without a QueryClient; a test file can mock it differently, and
// hooks/__tests__/useCategories.test.tsx covers the real hook.
jest.mock('@/hooks/useCategories', () => ({
  useCategories: () => require('@/lib/categories').BUILTIN_CATEGORIES,
}))
