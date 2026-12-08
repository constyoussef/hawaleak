import type { ReactElement } from 'react'
import { render } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { ThemeProvider } from '@/theme'

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 760 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
}

/** Render inside the providers every primitive needs. */
export function renderUi(ui: ReactElement) {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>{ui}</ThemeProvider>
    </SafeAreaProvider>,
  )
}
