import * as ImagePicker from 'expo-image-picker'
import * as Location from 'expo-location'
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator'
import { FileSystemUploadType, getInfoAsync, uploadAsync } from 'expo-file-system/legacy'
import { api } from './api'
import type { EvidencePayload } from './ownerClaims'

/** The API takes 1 byte to 8 MB (EVIDENCE_MAX_BYTES). */
export const EVIDENCE_MAX_BYTES = 8 * 1024 * 1024
/** GPS worse than this is shown as a warning (the officer sees the number too). */
export const ACCURACY_WARN_M = 100

/** A photo taken now, with where the phone says it was. */
export interface Evidence {
  uri: string
  lat: number
  lng: number
  accuracyM: number
  takenAt: Date
  sizeBytes: number
}

export type EvidenceFailure = 'camera' | 'location' | 'upload'

export class EvidenceError extends Error {
  constructor(readonly code: EvidenceFailure) {
    super(`evidence:${code}`)
  }
}

export const evidenceErrorText = (code: EvidenceFailure) =>
  ({
    camera: 'الكاميرا مش متاحة. اسمح للأبلكيشن بالكاميرا من إعدادات الموبايل. الصورة لازم تتصوّر من جوه الأبلكيشن.',
    location: 'مقدرناش ناخد موقعك. شغّل الـ GPS واسمح للأبلكيشن بالموقع، وبعدين صوّر تاني.',
    upload: 'الصورة مترفعتش. اتأكد من النت وجرّب تاني.',
  })[code]

/**
 * Take the photo with the camera and record where the phone is. The camera
 * only: there is no gallery fallback, a claim photo must be taken at the
 * place, now. Returns null when the user closes the camera.
 */
export async function captureEvidence(): Promise<Evidence | null> {
  const camera = await ImagePicker.requestCameraPermissionsAsync()
  if (!camera.granted) throw new EvidenceError('camera')
  const place = await Location.requestForegroundPermissionsAsync()
  if (place.status !== 'granted') throw new EvidenceError('location')

  let result: ImagePicker.ImagePickerResult
  try {
    result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 })
  } catch {
    throw new EvidenceError('camera')
  }
  if (result.canceled || !result.assets[0]) return null
  const takenAt = new Date()
  const asset = result.assets[0]

  let pos: Location.LocationObject
  try {
    pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest })
  } catch {
    throw new EvidenceError('location')
  }

  // Keep the camera's own file (it carries the EXIF position the server
  // reads) unless it must be re-encoded: not a JPEG, or over the size limit.
  let uri = asset.uri
  let sizeBytes = asset.fileSize ?? (await fileSize(uri))
  const isJpeg = (asset.mimeType ?? 'image/jpeg') === 'image/jpeg'
  if (!isJpeg || !sizeBytes || sizeBytes > EVIDENCE_MAX_BYTES) {
    const resized = await manipulateAsync(uri, [{ resize: { width: 2000 } }], {
      compress: 0.7,
      format: SaveFormat.JPEG,
    })
    uri = resized.uri
    sizeBytes = await fileSize(uri)
  }
  return {
    uri,
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    accuracyM: Math.max(0, Math.round(pos.coords.accuracy ?? 0)),
    takenAt,
    sizeBytes,
  }
}

async function fileSize(uri: string): Promise<number> {
  const info = await getInfoAsync(uri)
  return info.exists && 'size' in info ? info.size : 0
}

/** Presign, PUT the photo to the private evidence bucket, and return the payload the API takes. */
export async function uploadEvidence(evidence: Evidence): Promise<EvidencePayload> {
  const { data } = await api.post<{ data: { uploadUrl: string; key: string } }>('/claims/evidence', {
    sizeBytes: evidence.sizeBytes,
  })
  const res = await uploadAsync(data.data.uploadUrl, evidence.uri, {
    httpMethod: 'PUT',
    uploadType: FileSystemUploadType.BINARY_CONTENT,
    headers: { 'Content-Type': 'image/jpeg' },
  })
  if (res.status < 200 || res.status >= 300) throw new EvidenceError('upload')
  return {
    photoKey: data.data.key,
    photoLat: evidence.lat,
    photoLng: evidence.lng,
    photoAccuracyM: evidence.accuracyM,
    photoTakenAt: evidence.takenAt.toISOString(),
  }
}
