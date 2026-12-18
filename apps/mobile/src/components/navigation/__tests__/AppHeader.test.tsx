import { StyleSheet } from 'react-native'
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

const flat = (style: unknown) => StyleSheet.flatten(style as never) as Record<string, unknown>

describe('AppHeader', () => {
  it('puts the title in the same row as the back button, centred', () => {
    const root = render('الخصوصية')
    const [row] = byId(root, 'app-header-row')
    const [start] = byId(root, 'app-header-row-start')
    const [title] = byId(root, 'app-header-row-title')
    expect(title).toBeDefined()
    // Same row: the button side and the title are both inside one row view.
    expect(flat(row.props.style).flexDirection).toBe('row')
    expect(row.findAll((n) => n === start)).toHaveLength(1)
    expect(row.findAll((n) => n === title)).toHaveLength(1)
    // The title is not inside the button side, and is centred.
    expect(start.findAll((n) => n === title)).toHaveLength(0)
    expect(flat(title.props.style).textAlign).toBe('center')
    expect(title.props.numberOfLines).toBe(1)
    // Button side first, then title, then the balancing end side.
    const order = row
      .findAll((n) => typeof n.type === 'string' && /^app-header-row-(start|title|end)$/.test(n.props.testID ?? ''))
      .map((n) => n.props.testID)
    expect(order).toEqual(['app-header-row-start', 'app-header-row-title', 'app-header-row-end'])
  })

  it('renders only the button row when there is no title', () => {
    const root = render(undefined)
    expect(byId(root, 'app-header-row-start')).toHaveLength(1)
    expect(byId(root, 'app-header-row-title')).toHaveLength(0)
  })
})
