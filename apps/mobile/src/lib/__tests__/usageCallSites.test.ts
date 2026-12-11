import { Linking, Platform } from 'react-native'
import { trackEvent } from '../usage'
import { callPlace, whatsappPlace } from '../contact'
import { openDirections } from '../directions'

jest.mock('../usage', () => ({ trackEvent: jest.fn() }))
const track = trackEvent as jest.Mock
const open = jest.spyOn(Linking, 'openURL')

beforeEach(() => {
  track.mockReset()
  open.mockReset()
  open.mockResolvedValue(true)
})

describe('call, WhatsApp and directions tracking', () => {
  it('counts a call with the place id after the dialer link opened', async () => {
    let resolve: (v: boolean) => void = () => undefined
    open.mockReturnValueOnce(new Promise<boolean>((r) => (resolve = r)))
    const done = callPlace('0101 234 5678', 'p1')
    expect(track).not.toHaveBeenCalled()
    resolve(true)
    await done
    expect(open).toHaveBeenCalledWith('tel:01012345678')
    expect(track).toHaveBeenCalledWith('CALL', { placeId: 'p1' })
  })

  it('counts WhatsApp the same way', async () => {
    await whatsappPlace('01012345678', 'p2')
    expect(track).toHaveBeenCalledWith('WHATSAPP', { placeId: 'p2' })
  })

  it('counts nothing when the link fails to open, or with no place id', async () => {
    open.mockRejectedValueOnce(new Error('no handler'))
    await expect(callPlace('0101', 'p1')).rejects.toThrow()
    open.mockRejectedValueOnce(new Error('no handler'))
    await expect(whatsappPlace('0101', 'p1')).rejects.toThrow()
    expect(track).not.toHaveBeenCalled()
    await callPlace('0101')
    await whatsappPlace('0101')
    expect(track).not.toHaveBeenCalled()
  })

  it('counts directions with the place id once a maps link opened', async () => {
    Platform.OS = 'ios'
    await openDirections({ id: 'p3', lat: 1, lng: 2, name: 'N', nameAr: null })
    expect(track).toHaveBeenCalledTimes(1)
    expect(track).toHaveBeenCalledWith('DIRECTIONS', { placeId: 'p3' })
  })

  it('counts directions after the web fallback, and not when both fail', async () => {
    open.mockRejectedValueOnce(new Error('no maps app'))
    await openDirections({ id: 'p3', lat: 1, lng: 2, name: 'N', nameAr: null })
    expect(open).toHaveBeenCalledTimes(2)
    expect(track).toHaveBeenCalledTimes(1)
    track.mockReset()
    open.mockRejectedValue(new Error('none'))
    await expect(openDirections({ id: 'p3', lat: 1, lng: 2, name: 'N', nameAr: null })).rejects.toThrow()
    expect(track).not.toHaveBeenCalled()
  })

  it('counts nothing for a place without an id', async () => {
    await openDirections({ lat: 1, lng: 2, name: 'N', nameAr: null })
    expect(track).not.toHaveBeenCalled()
  })
})
