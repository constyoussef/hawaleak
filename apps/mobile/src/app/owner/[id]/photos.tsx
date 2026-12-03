import { useState } from 'react'
import { Alert, Image, ScrollView, StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { PlaceType, type OwnerPlace } from '@hawaleak/types'
import { BigButton } from '@/components/owner/OwnerUI'
import { ErrorState, LoadingState } from '@/components/states/ListStates'
import { AppText, Surface } from '@/components/ui'
import { useOwnerPlace, useUpdateOwnerPlace } from '@/hooks/useOwner'
import { buildPhotosUpdate } from '@/lib/ownerPayload'
import { captureStorefront, uploadPlacePhoto } from '@/lib/photos'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

export default function OwnerPhotosScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data: place, isPending, isError, refetch } = useOwnerPlace(id)
  if (isPending) return <LoadingState />
  if (isError || !place) return <ErrorState onRetry={refetch} />
  return <PhotosBody place={place} />
}

type Slot = 'coverImage' | 'menuUrl'

function PhotosBody({ place }: { place: OwnerPlace }) {
  const styles = useThemedStyles(makeStyles)
  const save = useUpdateOwnerPlace(place.id)
  const [busy, setBusy] = useState<Slot | null>(null)

  /** Take the photo, upload it, and save its URL right away. */
  const change = async (slot: Slot) => {
    setBusy(slot)
    try {
      const uri = await captureStorefront()
      if (!uri) return
      const url = await uploadPlacePhoto(uri)
      await save.mutateAsync(buildPhotosUpdate({ [slot]: url }))
      Alert.alert('اتحفظ ✓')
    } catch {
      Alert.alert('الصورة ماترفعتش', 'اتأكد من النت وجرّب تاني.')
    } finally {
      setBusy(null)
    }
  }

  const block = (slot: Slot, title: string, url: string | null | undefined, cta: string) => (
    <Surface style={styles.block}>
      <AppText variant="headline">{title}</AppText>
      {url ? (
        <Image source={{ uri: url }} style={styles.image} resizeMode="cover" />
      ) : (
        <View style={[styles.image, styles.empty]}>
          <AppText variant="label" color="ink3">
            لسه مفيش صورة
          </AppText>
        </View>
      )}
      <BigButton label={cta} tone="soft" busy={busy === slot} disabled={busy !== null} onPress={() => change(slot)} />
    </Surface>
  )

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {block('coverImage', 'صورة المكان من برّه', place.coverImage, place.coverImage ? 'غيّر الصورة' : 'صوّر المكان')}
      {place.type === PlaceType.RESTAURANT
        ? block('menuUrl', 'صورة المنيو', place.menuUrl, place.menuUrl ? 'غيّر المنيو' : 'صوّر المنيو')
        : null}
    </ScrollView>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxxl },
    block: { padding: space.lg, gap: space.md },
    image: { width: '100%', height: 200, borderRadius: radius.md, backgroundColor: t.colors.surface2 },
    empty: { alignItems: 'center', justifyContent: 'center' },
  })
