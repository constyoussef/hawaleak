import { act, fireEvent, screen } from '@testing-library/react-native'
import { Linking, Platform } from 'react-native'
import * as Updates from 'expo-updates'
import { UpdateRequiredScreen } from '../UpdateRequiredScreen'
import { renderUi } from '@/components/ui/__tests__/testUtils'

jest.mock('expo-updates', () => ({
  isEnabled: false,
  useUpdates: jest.fn(),
  checkForUpdateAsync: jest.fn(() => Promise.resolve()),
  fetchUpdateAsync: jest.fn(() => Promise.resolve()),
  reloadAsync: jest.fn(() => Promise.resolve()),
}))

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: {
      extra: { updateUrls: { ios: 'itms-beta://', android: 'https://play.google.com/store/apps/details?id=com.hawaleak.app' } },
    },
  },
}))

const mocked = Updates as jest.Mocked<typeof Updates>
const setUpdates = (state: { isUpdateAvailable: boolean; isUpdatePending: boolean }) =>
  (mocked.useUpdates as jest.Mock).mockReturnValue(state)

beforeEach(() => jest.clearAllMocks())

describe('UpdateRequiredScreen', () => {
  it('shows the title and only the store button when no OTA is available', () => {
    setUpdates({ isUpdateAvailable: false, isUpdatePending: false })
    renderUi(<UpdateRequiredScreen />)
    expect(screen.getByText('فيه تحديث جديد لازم')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'حدّث دلوقتي' })).toBeNull()
    const label = Platform.OS === 'ios' ? 'افتح TestFlight' : 'افتح المتجر'
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    fireEvent.press(screen.getByRole('button', { name: label }))
    expect(open).toHaveBeenCalledWith(Platform.OS === 'ios' ? 'itms-beta://' : expect.stringContaining('com.hawaleak.app'))
  })

  it('fetches then reloads when an OTA is available', async () => {
    setUpdates({ isUpdateAvailable: true, isUpdatePending: false })
    renderUi(<UpdateRequiredScreen />)
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'حدّث دلوقتي' }))
    })
    expect(mocked.fetchUpdateAsync).toHaveBeenCalledTimes(1)
    expect(mocked.reloadAsync).toHaveBeenCalledTimes(1)
  })

  it('reloads straight away when the OTA is already downloaded', async () => {
    setUpdates({ isUpdateAvailable: false, isUpdatePending: true })
    renderUi(<UpdateRequiredScreen />)
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'حدّث دلوقتي' }))
    })
    expect(mocked.fetchUpdateAsync).not.toHaveBeenCalled()
    expect(mocked.reloadAsync).toHaveBeenCalledTimes(1)
  })

  it('shows an error and lets the user retry when the download fails', async () => {
    setUpdates({ isUpdateAvailable: true, isUpdatePending: false })
    mocked.fetchUpdateAsync.mockRejectedValueOnce(new Error('offline'))
    renderUi(<UpdateRequiredScreen />)
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'حدّث دلوقتي' }))
    })
    expect(screen.getByText('التحديث موصلش. اتأكد من النت وجرّب تاني.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'حدّث دلوقتي' })).not.toBeDisabled()
  })
})
