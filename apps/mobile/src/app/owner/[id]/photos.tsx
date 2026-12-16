import { useState } from 'react'
import { Image, ScrollView, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLocalSearchParams } from 'expo-router'
import type { OwnerPlace } from '@hawaleak/types'
import { placeCategory } from '@/lib/categories'
import { Banner, Button, ErrorState, SectionHeader, Text, useToast } from '@/components/ui'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { useOwnerPlace, useUpdateOwnerPlace } from '@/hooks/useOwner'
import { buildPhotosUpdate } from '@/lib/ownerPayload'
import { captureStorefront, uploadPlacePhoto } from '@/lib/photos'
import { useOwnerStrings } from '@/i18n/owner'
import { useUiStrings } from '@/i18n/ui'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

export default function OwnerPhotosScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const styles = useThemedStyles(makeStyles)
  const { data: place, isPending, isError, refetch } = useOwnerPlace(id)
  if (isPending) return <ScreenSkeleton rows={2} />
  if (isError || !place)
    return (
      <View style={styles.content}>
        <ErrorState onRetry={refetch} />
      </View>
    )
  return <PhotosBody place={place} />
}

type Slot = 'coverImage' | 'menuUrl'

function PhotosBody({ place }: { place: OwnerPlace }) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const toast = useToast()
  const t = useOwnerStrings()
  const ui = useUiStrings()
  const save = useUpdateOwnerPlace(place.id)
  const [busy, setBusy] = useState<Slot | null>(null)
  const [error, setError] = useState<string | null>(null)

  /** Take the photo, upload it, and save its URL right away. */
  const change = async (slot: Slot) => {
    setBusy(slot)
    setError(null)
    try {
      const uri = await captureStorefront()
      if (!uri) return
      const url = await uploadPlacePhoto(uri)
      await save.mutateAsync(buildPhotosUpdate({ [slot]: url }))
      toast.show(ui.savedToast)
    } catch {
      setError(t.photos.uploadFailed)
    } finally {
      setBusy(null)
    }
  }

  const block = (slot: Slot, title: string, url: string | null | undefined, cta: string) => (
    <View style={styles.block}>
      <SectionHeader title={title} />
      {url ? (
        <Image
          source={{ uri: url }}
          style={styles.image}
          resizeMode="cover"
          accessibilityLabel={title}
        />
      ) : (
        <View style={[styles.image, styles.empty]}>
          <Ionicons name="camera-outline" size={32} color={colors.ink2} />
          <Text variant="bodyLarge" color="ink2">
            {t.photos.noPhotoYet}
          </Text>
        </View>
      )}
      <Button
        label={cta}
        variant="secondary"
        size="lg"
        icon="camera-outline"
        loading={busy === slot}
        disabled={busy !== null}
        onPress={() => change(slot)}
      />
    </View>
  )

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View>
        <Text variant="label" color="ink2">
          {t.common.myPlace}
        </Text>
        <Text variant="largeHeading" accessibilityRole="header">
          {t.photos.title}
        </Text>
      </View>
      {error ? <Banner variant="warning" message={error} /> : null}
      {block('coverImage', t.photos.storefrontTitle, place.coverImage, place.coverImage ? t.photos.changePhoto : t.photos.takePhoto)}
      {/* Menus belong to restaurants (the only built-in with a menu photo). */}
      {placeCategory(place).slug === 'restaurant'
        ? block('menuUrl', t.photos.menuTitle, place.menuUrl, place.menuUrl ? t.photos.changeMenu : t.photos.takeMenu)
        : null}
    </ScrollView>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    content: { padding: space.xl, gap: space.xl, paddingBottom: space.xxxl },
    block: { gap: space.md },
    image: {
      width: '100%',
      aspectRatio: 16 / 10,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
    },
    empty: { borderWidth: 2, borderStyle: 'dashed', borderColor: t.colors.separator, alignItems: 'center', justifyContent: 'center', gap: space.sm },
  })
