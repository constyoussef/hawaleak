import * as ImagePicker from 'expo-image-picker'
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator'
import { FileSystemUploadType, uploadAsync } from 'expo-file-system/legacy'
import type { PresignResponse } from '@hawaleak/types'
import { api } from '@/lib/auth'

/**
 * Take a storefront photo with the camera (gallery when no camera, e.g. the
 * simulator), downscaled to keep uploads fast on mobile data.
 * Returns a local file URI, or null if the user cancelled.
 */
export async function captureStorefront(): Promise<string | null> {
  const camera = await ImagePicker.requestCameraPermissionsAsync()
  let result: ImagePicker.ImagePickerResult
  try {
    if (!camera.granted) throw new Error('no-camera')
    result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
  } catch {
    result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 })
  }
  if (result.canceled || !result.assets[0]) return null
  const resized = await manipulateAsync(result.assets[0].uri, [{ resize: { width: 1600 } }], {
    compress: 0.7,
    format: SaveFormat.JPEG,
  })
  return resized.uri
}

/** Upload a local JPEG to R2 via a presigned URL; returns its public URL. */
export async function uploadPlacePhoto(localUri: string): Promise<string> {
  const { data } = await api.post<PresignResponse>('/uploads/presign', { contentType: 'image/jpeg' })
  const res = await uploadAsync(data.data.uploadUrl, localUri, {
    httpMethod: 'PUT',
    uploadType: FileSystemUploadType.BINARY_CONTENT,
    headers: { 'Content-Type': 'image/jpeg' },
  })
  if (res.status < 200 || res.status >= 300) throw new Error(`Photo upload failed (${res.status})`)
  return data.data.publicUrl
}
