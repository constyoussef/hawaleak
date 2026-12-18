import { create, act, type ReactTestInstance } from 'react-test-renderer'
import type { NativeStackHeaderProps } from 'expo-router'
import { ThemeProvider } from '@/theme'
import { AppHeader } from '../AppHeader'

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }))
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 0, left: 0, right: 0 }),
}))

function render(title?: string) {
  const props = {
    navigation: { goBack: jest.fn(), canGoBack: () => true },
    options: { title },
    back: { title: 'x' },
  } as unknown as NativeStackHeaderProps
  let tree!: ReturnType<typeof create>
  act(() => {
    tree = create(
      <ThemeProvider>
        <AppHeader {...props} />
      </ThemeProvider>,
    )
  })
  return tree.root
}

const byId = (root: ReactTestInstance, id: string) =>
  root.findAll((n) => n.props.testID === id && typeof n.type === 'string')

describe('AppHeader', () => {
  it('puts the title below the button row, not inside it', () => {
    const root = render('الخصوصية')
    const [buttons] = byId(root, 'app-header-buttons')
    const [title] = byId(root, 'app-header-title')
    const [bar] = byId(root, 'app-header')
    expect(title).toBeDefined()
    // The title is not a descendant of the button row...
    expect(buttons.findAll((n) => n === title)).toHaveLength(0)
    // ...and it comes after the row in the bar (document order).
    const order = bar
      .findAll((n) => typeof n.type === 'string' && /^app-header-(buttons|title)$/.test(n.props.testID ?? ''))
      .map((n) => n.props.testID)
    expect(order[0]).toBe('app-header-buttons')
    expect(order).toContain('app-header-title')
  })

  it('renders only the button row when there is no title', () => {
    const root = render(undefined)
    expect(byId(root, 'app-header-buttons')).toHaveLength(1)
    expect(byId(root, 'app-header-title')).toHaveLength(0)
  })
})
