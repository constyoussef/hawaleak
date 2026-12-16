import { useState } from 'react'
import { useLocale } from '@hawaleak/i18n'
import { getBranchText, useBranchText } from '@/i18n/branch'
import { Image, View } from 'react-native'
import { AppText, Button } from '@/components/ui'
import { saveErrorMessage, saveText, updateBranch } from '@/lib/ownerApi'
import { buildPhotosUpdate } from '@/lib/ownerPayload'
import { captureStorefront, uploadPlacePhoto } from '@/lib/photos'
import { radius, space, useTheme } from '@/theme'
import { Section, type SectionProps } from './Section'
import { useSaver } from './useSaver'

type Slot = 'coverImage' | 'menuUrl'

/** Arabic copy, kept for tests and existing callers; the component follows the active language. */
export const PHOTOS_TEXT = getBranchText('ar').photos

/** Cover (and, for restaurants, menu) photo: presign, upload, then PATCH its URL. */
export function PhotosSection({ place, onPlace, canEdit, showMenu }: SectionProps & { showMenu: boolean }) {
  const PHOTOS_TEXT = useBranchText().photos
  const { locale } = useLocale()
  const { colors } = useTheme()
  const saver = useSaver()
  const [busy, setBusy] = useState<Slot | null>(null)

  /** Take the photo, upload it, and save its URL right away. */
  const change = async (slot: Slot) => {
    setBusy(slot)
    try {
      const next = await saver.run(
        async () => {
          const uri = await captureStorefront()
          if (!uri) throw new Cancelled()
          const url = await uploadPlacePhoto(uri)
          return updateBranch(place.id, buildPhotosUpdate({ [slot]: url }))
        },
        // An API refusal (403/404/400) keeps its own message; anything else is an upload problem.
        (e) => {
          if (e instanceof Cancelled) return ''
          const t = saveText(locale)
          const msg = saveErrorMessage(e, locale)
          return msg === t.forbidden || msg === t.notFound || msg === t.invalid ? msg : t.upload
        },
      )
      if (next) onPlace(next)
    } finally {
      setBusy(null)
    }
  }

  const block = (slot: Slot, title: string, url: string | null | undefined, cta: string) => (
    <View style={{ gap: space.sm }}>
      <AppText variant="label">{title}</AppText>
      {url ? (
        <Image
          source={{ uri: url }}
          accessibilityLabel={title}
          resizeMode="cover"
          style={{ width: '100%', aspectRatio: 16 / 10, borderRadius: radius.lg, backgroundColor: colors.surface2 }}
        />
      ) : (
        <View
          style={{
            width: '100%',
            aspectRatio: 16 / 10,
            borderRadius: radius.lg,
            borderWidth: 2,
            borderStyle: 'dashed',
            borderColor: colors.separator,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppText variant="body" tone="ink2">
            {PHOTOS_TEXT.none}
          </AppText>
        </View>
      )}
      {canEdit ? (
        <Button
          variant="secondary"
          label={cta}
          loading={busy === slot}
          disabled={busy !== null}
          onPress={() => void change(slot)}
        />
      ) : null}
    </View>
  )

  return (
    <Section title={PHOTOS_TEXT.title} error={saver.error} saved={saver.saved}>
      {block('coverImage', PHOTOS_TEXT.cover, place.coverImage, place.coverImage ? PHOTOS_TEXT.change : PHOTOS_TEXT.take)}
      {showMenu
        ? block('menuUrl', PHOTOS_TEXT.menu, place.menuUrl, place.menuUrl ? PHOTOS_TEXT.changeMenu : PHOTOS_TEXT.takeMenu)
        : null}
    </Section>
  )
}

/** Thrown when the user backs out of the camera: not an error, nothing to show. */
class Cancelled extends Error {}
