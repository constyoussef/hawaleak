import { render, screen } from '@testing-library/react-native'
import { Text } from 'react-native'
import { ThemeProvider, useTheme } from '@/theme'
import { useThemeStore } from '@/store/useThemeStore'

function SchemeProbe() {
  return <Text>{useTheme().scheme}</Text>
}

describe('ThemeProvider scheme override', () => {
  it('forces dark for a subtree even when the app is light (reels)', () => {
    useThemeStore.setState({ preference: 'light' })
    render(
      <ThemeProvider>
        <SchemeProbe />
        <ThemeProvider scheme="dark">
          <SchemeProbe />
        </ThemeProvider>
      </ThemeProvider>,
    )
    expect(screen.getAllByText(/light|dark/).map((n) => n.props.children)).toEqual(['light', 'dark'])
  })
})
