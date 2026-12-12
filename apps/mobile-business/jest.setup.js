// expo-router pulls ESM-only navigation code that jest does not transform;
// screens only need a router and params in tests.
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) }
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
  Stack: () => null,
  Tabs: () => null,
}))
