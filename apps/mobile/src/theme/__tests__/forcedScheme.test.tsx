import { render, screen } from '@testing-library/react-native'
import { Text } from 'react-native'
import { EMBER, ThemeProvider, useTheme } from '@/theme'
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

  it('replaces the whole theme for a subtree with `theme` (Ember)', () => {
    useThemeStore.setState({ preference: 'light' })
    function CanvasProbe() {
      return <Text>{useTheme().colors.canvas}</Text>
    }
    render(
      <ThemeProvider>
        <CanvasProbe />
        <ThemeProvider theme={EMBER}>
          <CanvasProbe />
        </ThemeProvider>
      </ThemeProvider>,
    )
    expect(screen.getAllByText(/^#/).map((n) => n.props.children)).toEqual(['#F7F4FC', '#0D0816'])
  })
})
