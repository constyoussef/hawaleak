const mockGet = jest.fn()
const mockAsk = jest.fn()
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: (...a: unknown[]) => mockGet(...a),
  requestForegroundPermissionsAsync: (...a: unknown[]) => mockAsk(...a),
  getLastKnownPositionAsync: async () => null,
  getCurrentPositionAsync: async () => ({ coords: { latitude: 30.7, longitude: 31.8 } }),
  Accuracy: { Balanced: 3 },
}))

import { resetLocationStore, useLocationStore } from '../useLocationStore'

beforeEach(() => {
  mockGet.mockReset()
  mockAsk.mockReset()
  resetLocationStore()
})

describe('useLocationStore', () => {
  it('never prompts on first use: only reads the permission', async () => {
    mockGet.mockResolvedValue({ status: 'undetermined', canAskAgain: true })
    await useLocationStore.getState().init()
    const s = useLocationStore.getState()
    expect(mockAsk).not.toHaveBeenCalled()
    expect(s).toMatchObject({ location: null, resolved: true, status: 'undetermined', canAskAgain: true })
  })

  it('fetches the position when already granted', async () => {
    mockGet.mockResolvedValue({ status: 'granted', canAskAgain: true })
    await useLocationStore.getState().init()
    expect(useLocationStore.getState()).toMatchObject({
      location: { lat: 30.7, lng: 31.8 },
      status: 'granted',
      resolved: true,
    })
  })

  it('request() prompts, and on a grant updates the shared position', async () => {
    mockGet.mockResolvedValue({ status: 'undetermined', canAskAgain: true })
    await useLocationStore.getState().init()
    mockAsk.mockResolvedValue({ status: 'granted', canAskAgain: true })
    await useLocationStore.getState().request()
    expect(useLocationStore.getState()).toMatchObject({ status: 'granted', location: { lat: 30.7, lng: 31.8 } })
  })

  it('a refusal that cannot be asked again is reported', async () => {
    mockGet.mockResolvedValue({ status: 'undetermined', canAskAgain: true })
    await useLocationStore.getState().init()
    mockAsk.mockResolvedValue({ status: 'denied', canAskAgain: false })
    await useLocationStore.getState().request()
    expect(useLocationStore.getState()).toMatchObject({ status: 'denied', canAskAgain: false, location: null })
  })
})
