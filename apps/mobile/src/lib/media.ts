const IMAGE_EXT = /\.(jpe?g|png|webp|heic|gif)$/i

/**
 * True when a URL points at an image file (uploaded photos are
 * `places/<uuid>.jpg`). Anything else, e.g. a Facebook menu link typed in
 * the admin, is opened as a link instead of rendered as a blank image.
 */
export function isImageUrl(url: string | null | undefined): boolean {
  if (!url) return false
  const path = url.split(/[?#]/)[0]
  return IMAGE_EXT.test(path)
}
