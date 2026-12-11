import { create, act, type ReactTestInstance } from 'react-test-renderer'
import type { BottomTabBarProps } from 'expo-router/js-tabs'
import { ThemeProvider } from '@/theme'
import { haptics } from '@/lib/haptics'
import { TabBar } from '../TabBar'

jest.mock('@/lib/haptics', () => ({
  haptics: { selection: jest.fn(), light: jest.fn() },
}))

beforeEach(() => jest.clearAllMocks())

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }))
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

const TITLES: Record<string, string> = {
  index: 'الرئيسية',
  map: 'الخريطة',
  saved: 'المحفوظات',
  profile: 'حسابي',
}

function setup(activeIndex = 0) {
  const routes = Object.keys(TITLES).map((name) => ({
    key: `${name}-key`,
    name,
    params: undefined,
  }))
  const navigation = {
    emit: jest.fn(() => ({ defaultPrevented: false })),
    navigate: jest.fn(),
  }
  const descriptors = Object.fromEntries(
    routes.map((r) => [r.key, { options: { title: TITLES[r.name] } }]),
  )
  const props = {
    state: { index: activeIndex, routes },
    descriptors,
    navigation,
    insets: { top: 0, bottom: 0, left: 0, right: 0 },
  } as unknown as BottomTabBarProps
  let tree!: ReturnType<typeof create>
  act(() => {
    tree = create(
      <ThemeProvider>
        <TabBar {...props} />
      </ThemeProvider>,
    )
  })
  const tabs = tree.root.findAll(
    (n: ReactTestInstance) =>
      n.props.accessibilityRole === 'tab' &&
      typeof n.props.onPress === 'function',
  )
  return { navigation, tabs, tree }
}

describe('TabBar', () => {
  it('renders the four tabs', () => {
    const { tabs } = setup()
    expect(tabs.map((t) => t.props.accessibilityLabel)).toEqual(
      Object.values(TITLES),
    )
  })

  it('marks only the active tab as selected', () => {
    const { tabs } = setup(2)
    expect(tabs.map((t) => t.props.accessibilityState.selected)).toEqual([
      false,
      false,
      true,
      false,
    ])
  })

  it('shows the peach dot on the active tab only', () => {
    const { tree } = setup(1)
    expect(tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'tab-active-dot').length).toBe(1)
  })

  it('navigates when an inactive tab is pressed', () => {
    const { tabs, navigation } = setup(0)
    act(() => tabs[1].props.onPress())
    expect(navigation.navigate).toHaveBeenCalledWith('map', undefined)
    expect(haptics.selection).toHaveBeenCalledTimes(1)
  })

  it('does not navigate when the active tab is pressed', () => {
    const { tabs, navigation } = setup(0)
    act(() => tabs[0].props.onPress())
    expect(navigation.navigate).not.toHaveBeenCalled()
    expect(haptics.selection).not.toHaveBeenCalled()
  })
})
