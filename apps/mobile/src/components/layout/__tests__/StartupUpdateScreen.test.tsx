import { screen } from '@testing-library/react-native'
import * as Updates from 'expo-updates'
import { StartupUpdateScreen } from '../StartupUpdateScreen'
import { renderUi } from '@/components/ui/__tests__/testUtils'

jest.mock('expo-updates', () => ({ useUpdates: jest.fn() }))

const progress = (downloadProgress?: number) =>
  (Updates.useUpdates as jest.Mock).mockReturnValue({ downloadProgress })

describe('StartupUpdateScreen', () => {
  it('shows the download percent with Western digits and a progressbar value', () => {
    progress(0.42)
    renderUi(<StartupUpdateScreen phase="downloading" />)
    expect(screen.getByText('جاري تحميل التحديث… 42%')).toBeTruthy()
    expect(screen.getByRole('progressbar').props.accessibilityValue).toEqual({ min: 0, max: 100, now: 42 })
  })

  it('starts at 0% when no progress is known yet', () => {
    progress(undefined)
    renderUi(<StartupUpdateScreen phase="downloading" />)
    expect(screen.getByText('جاري تحميل التحديث… 0%')).toBeTruthy()
  })

  it('shows the applying text at 100%', () => {
    progress(0.9)
    renderUi(<StartupUpdateScreen phase="applying" />)
    expect(screen.getByText('جاري تطبيق التحديث…')).toBeTruthy()
    expect(screen.getByRole('progressbar').props.accessibilityValue.now).toBe(100)
  })
})
