import { Linking, Platform } from 'react-native'
import { directionsTarget, openDirections } from '../directions'

jest.mock('../usage', () => ({ trackEvent: jest.fn() }))

describe('directions', () => {
  const base = { lat: 30.7, lng: 31.8, name: 'Clinic', nameAr: 'عيادة' }

  it('prefers the navigation point (the entrance) over the place point', () => {
    expect(directionsTarget({ ...base, navigation: { lat: 30.701, lng: 31.801, kind: 'ENTRANCE' } })).toEqual({ lat: 30.701, lng: 31.801 })
  })

  it('falls back to the place point without navigation', () => {
    expect(directionsTarget(base)).toEqual({ lat: 30.7, lng: 31.8 })
  })

  it('opens the maps app at the entrance point', async () => {
    Platform.OS = 'android'
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    await openDirections({ ...base, navigation: { lat: 30.701, lng: 31.801, kind: 'ENTRANCE' } })
    expect(open).toHaveBeenCalledWith(expect.stringContaining('geo:30.701,31.801?q=30.701,31.801'))
    open.mockRestore()
  })
})
