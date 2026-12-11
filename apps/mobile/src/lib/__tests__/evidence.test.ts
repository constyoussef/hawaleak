import * as ImagePicker from 'expo-image-picker'
import * as Location from 'expo-location'
import { api } from '../api'
import { EvidenceError, captureEvidence, uploadEvidence } from '../evidence'

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}))
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  Accuracy: { Highest: 6 },
}))
jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(async () => ({ uri: 'file:///resized.jpg' })),
  SaveFormat: { JPEG: 'jpeg' },
}))
const mockUpload = jest.fn()
jest.mock('expo-file-system/legacy', () => ({
  FileSystemUploadType: { BINARY_CONTENT: 0 },
  getInfoAsync: jest.fn(async () => ({ exists: true, size: 1234 })),
  uploadAsync: (...args: unknown[]) => mockUpload(...args),
}))
jest.mock('../api', () => ({ api: { post: jest.fn() } }))

const picker = ImagePicker as jest.Mocked<typeof ImagePicker>
const location = Location as jest.Mocked<typeof Location>

const shot = { canceled: false, assets: [{ uri: 'file:///shot.jpg', mimeType: 'image/jpeg', fileSize: 2_000_000 }] }

beforeEach(() => {
  jest.clearAllMocks()
  picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true } as never)
  location.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' } as never)
  picker.launchCameraAsync.mockResolvedValue(shot as never)
  location.getCurrentPositionAsync.mockResolvedValue({ coords: { latitude: 30.1, longitude: 31.2, accuracy: 12.4 } } as never)
})

describe('captureEvidence', () => {
  it('takes the photo with the camera and records GPS and its accuracy', async () => {
    const ev = await captureEvidence()
    expect(ev).toMatchObject({ uri: 'file:///shot.jpg', lat: 30.1, lng: 31.2, accuracyM: 12, sizeBytes: 2_000_000 })
    expect(ev?.takenAt).toBeInstanceOf(Date)
    expect(picker.launchImageLibraryAsync).not.toHaveBeenCalled()
  })

  it('has no gallery fallback: a denied or broken camera is an error, not a picker', async () => {
    picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: false } as never)
    await expect(captureEvidence()).rejects.toMatchObject({ code: 'camera' })
    picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true } as never)
    picker.launchCameraAsync.mockRejectedValue(new Error('no camera'))
    await expect(captureEvidence()).rejects.toBeInstanceOf(EvidenceError)
    expect(picker.launchImageLibraryAsync).not.toHaveBeenCalled()
  })

  it('needs location permission and a position', async () => {
    location.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' } as never)
    await expect(captureEvidence()).rejects.toMatchObject({ code: 'location' })
    location.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' } as never)
    location.getCurrentPositionAsync.mockRejectedValue(new Error('off'))
    await expect(captureEvidence()).rejects.toMatchObject({ code: 'location' })
  })

  it('returns null when the camera is closed', async () => {
    picker.launchCameraAsync.mockResolvedValue({ canceled: true, assets: [] } as never)
    await expect(captureEvidence()).resolves.toBeNull()
  })

  it('re-encodes a photo over the 8 MB limit', async () => {
    picker.launchCameraAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///big.jpg', mimeType: 'image/jpeg', fileSize: 9_000_000 }],
    } as never)
    const ev = await captureEvidence()
    expect(ev?.uri).toBe('file:///resized.jpg')
    expect(ev?.sizeBytes).toBe(1234)
  })
})

describe('uploadEvidence', () => {
  const evidence = { uri: 'file:///shot.jpg', lat: 30.1, lng: 31.2, accuracyM: 12, takenAt: new Date('2026-12-10T10:00:00Z'), sizeBytes: 2_000_000 }

  it('presigns with the size, PUTs the file, and returns the claim fields', async () => {
    ;(api.post as jest.Mock).mockResolvedValue({ data: { data: { uploadUrl: 'https://r2/put', key: 'evidence/u1/a.jpg' } } })
    mockUpload.mockResolvedValue({ status: 200 })
    await expect(uploadEvidence(evidence)).resolves.toEqual({
      photoKey: 'evidence/u1/a.jpg',
      photoLat: 30.1,
      photoLng: 31.2,
      photoAccuracyM: 12,
      photoTakenAt: '2026-12-10T10:00:00.000Z',
    })
    expect(api.post).toHaveBeenCalledWith('/claims/evidence', { sizeBytes: 2_000_000 })
    expect(mockUpload).toHaveBeenCalledWith('https://r2/put', 'file:///shot.jpg', expect.objectContaining({ httpMethod: 'PUT', headers: { 'Content-Type': 'image/jpeg' } }))
  })

  it('a failed PUT is an upload error', async () => {
    ;(api.post as jest.Mock).mockResolvedValue({ data: { data: { uploadUrl: 'https://r2/put', key: 'k' } } })
    mockUpload.mockResolvedValue({ status: 403 })
    await expect(uploadEvidence(evidence)).rejects.toMatchObject({ code: 'upload' })
  })
})
