// Native modules that don't exist under Jest.
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
)

// Icon fonts load asynchronously and trigger act() warnings; a plain stand-in is enough.
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native')
  const Ionicons = ({ name }) => require('react').createElement(Text, null, name)
  Ionicons.glyphMap = {}
  return { Ionicons }
})

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) }
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
  Stack: () => null,
  Tabs: () => null,
}))
