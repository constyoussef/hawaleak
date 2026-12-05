// Native modules that don't exist under Jest.
// Reanimated 4's own mock still loads react-native-worklets' native module, so use a minimal stand-in.
jest.mock('react-native-reanimated', () => {
  const React = require('react')
  const { View } = require('react-native')
  const AnimatedView = React.forwardRef((props, ref) =>
    React.createElement(View, { ...props, ref }),
  )
  return {
    __esModule: true,
    default: { View: AnimatedView },
    useSharedValue: (initial) => React.useRef({ value: initial }).current,
    useAnimatedStyle: (factory) => factory(),
    useReducedMotion: () => false,
    withTiming: (to) => to,
    withSpring: (to) => to,
    withRepeat: (to) => to,
  }
})
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)
