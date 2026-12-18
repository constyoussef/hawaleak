import { useMemo, useState } from 'react'
import { Image, Linking, Modal, Pressable, StyleSheet, View } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import { useLocalSearchParams, useRouter } from 'expo-router'
import type { AttributeDefinition, PublicPlace } from '@hawaleak/types'
import {
  AppText,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  SectionHeader,
  Skeleton,
  Surface,
  Thumbnail,
} from '@/components/ui'
import { worldFor } from '@/components/worlds/registry'
import { useTint } from '@/components/worlds/shared/tint'
import { ProfileShell } from '@/components/worlds/profile/ProfileShell'
import { splitDetail } from '@/components/places/DetailsSection'
import { PlaceDoctors } from '@/components/doctors/PlaceDoctors'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { usePlace } from '@/hooks/usePlaces'
import { attributeChips, definitionsFor, placeCategory } from '@/lib/categories'
import { useCategories } from '@/hooks/useCategories'
import { isImageUrl } from '@/lib/media'
import { usePlaceStrings } from '@/i18n/place'
import { DARK, radius, space, useThemedStyles, type Theme } from '@/theme'

/** Height of the loading skeleton's cover block. */
const COVER_SKELETON = 176

/** `?from=` carries a category slug; the first release used the plural for restaurants. */
const fromSlug = (from: string | undefined) => (from === 'restaurants' ? 'restaurant' : from)

/**
 * The place page. Which page it is comes from the world registry: a world
 * with its own `Profile` draws its place, every other category gets the shared
 * profile. A list opens this route with `?from=<slug>` so the loading and
 * error states already render inside that world's `Frame` (a restaurant's
 * Ember, for one) and the user sees no flash of another look on the way in.
 */
export default function PlaceDetailScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>()
  const { data: place, isLoading, isError, refetch } = usePlace(id)

  if (!place) {
    const Frame = from ? worldFor({ slug: fromSlug(from)! }).Frame : undefined
    const state = <PlaceState loading={isLoading} error={isError} onRetry={refetch} framed={!!Frame} />
    return Frame ? <Frame>{state}</Frame> : state
  }
  const Profile = worldFor(placeCategory(place)).Profile ?? PlaceProfile
  return <Profile place={place} />
}

/** Skeleton, error or "not found", with a back button. `framed`: sits on its world's own canvas. */
function PlaceState({
  loading,
  error,
  onRetry,
  framed,
}: {
  loading: boolean
  error: boolean
  onRetry: () => void
  framed: boolean
}) {
  const router = useRouter()
  const styles = useThemedStyles(makeStyles)
  const t = usePlaceStrings()
  const { isRTL } = useLocale()
  const backIcon = isRTL ? 'chevron-forward' : 'chevron-back'
  return (
    <View style={framed ? styles.fill : styles.screen}>
      <ScreenSafeArea>
        <View style={styles.stateBar}>
          <IconButton
            icon={backIcon}
            iconSize={24}
            accessibilityLabel={t.back}
            onPress={() => router.back()}
          />
        </View>
        {loading ? (
          <PlaceSkeleton />
        ) : (
          <View style={styles.statePad}>
            {error ? (
              <ErrorState onRetry={onRetry} title={t.loadErrorTitle} />
            ) : (
              <EmptyState
                title={t.placeNotFound}
                icon="help-circle-outline"
                action={{ label: t.back, onPress: () => router.back() }}
              />
            )}
          </View>
        )}
      </ScreenSafeArea>
    </View>
  )
}

function PlaceSkeleton() {
  const styles = useThemedStyles(makeStyles)
  return (
    <View testID="place-skeleton" style={styles.skeleton}>
      <Skeleton height={COVER_SKELETON} radius={radius.lg} />
      <Skeleton width="30%" height={14} />
      <Skeleton width="65%" height={28} />
      <Skeleton height={72} radius={radius.md} />
      <Skeleton height={160} radius={radius.md} />
    </View>
  )
}

function PlaceProfile({ place }: { place: PublicPlace }) {
  const styles = useThemedStyles(makeStyles)
  const t = usePlaceStrings()
  const category = placeCategory(place)
  const colorKey = category.colorKey
  const tint = useTint(colorKey)
  const categories = useCategories()
  const chips = useMemo(
    () => detailChips(place, definitionsFor(categories, category.id), t),
    [place, categories, category.id, t],
  )
  const [menuOpen, setMenuOpen] = useState(false)
  const offerings = place.offerings?.trim()
  const details = [
    {
      key: 'facts',
      items: chips.map((c, i) => {
        const { label, value } = splitDetail(c)
        return { key: `${i}:${c}`, icon: 'checkmark-circle-outline' as const, label, value }
      }),
    },
  ]

  return (
    <ProfileShell place={place} tint={tint} details={details}>
      {offerings ? (
        <View style={styles.section}>
          <SectionHeader title={t.offersHeading} />
          <AppText variant="body" color="ink2">
            {offerings}
          </AppText>
        </View>
      ) : null}

      {place.menuUrl ? (
        <View style={styles.section}>
          <SectionHeader title={t.menuHeading} />
          <Surface variant="card" radius={radius.lg} style={styles.menuCard}>
            {isImageUrl(place.menuUrl) ? (
              <ListRow
                leading={<Thumbnail uri={place.menuUrl} size={56} />}
                title={t.menuHeading}
                subtitle={t.tapToViewMenu}
                chevron
                accessibilityLabel={t.openMenuA11y}
                onPress={() => setMenuOpen(true)}
              />
            ) : (
              <ListRow
                icon="open-outline"
                colorKey={colorKey}
                title={t.openMenuButton}
                chevron
                onPress={() => Linking.openURL(place.menuUrl!)}
              />
            )}
          </Surface>
          {isImageUrl(place.menuUrl) ? (
            <Modal
              visible={menuOpen}
              transparent
              animationType="fade"
              onRequestClose={() => setMenuOpen(false)}
            >
              <Pressable
                style={styles.menuBackdrop}
                onPress={() => setMenuOpen(false)}
                accessibilityRole="button"
                accessibilityLabel={t.close}
              >
                <Image source={{ uri: place.menuUrl }} style={styles.menuFull} resizeMode="contain" />
              </Pressable>
            </Modal>
          ) : null}
        </View>
      ) : null}

      {category.supportsDoctors ? <PlaceDoctors placeId={place.id} /> : null}
    </ProfileShell>
  )
}

/**
 * The details list: 24 h and delivery (shared columns), then the category's
 * fields with a public value (see attributeChips).
 */
function detailChips(
  place: PublicPlace,
  definitions: AttributeDefinition[],
  t: Pick<ReturnType<typeof usePlaceStrings>, 'open24Hours' | 'delivers'>,
): string[] {
  return [
    place.isOpen24Hours ? t.open24Hours : null,
    place.hasDelivery ? t.delivers : null,
    ...attributeChips(definitions, place.attributes),
  ].filter((c): c is string => !!c)
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: _t.colors.canvas },
    fill: { flex: 1 },
    stateBar: { paddingHorizontal: space.lg, paddingVertical: space.sm },
    statePad: { paddingHorizontal: space.lg },
    skeleton: { padding: space.lg, gap: space.lg },
    section: { gap: space.md },
    menuCard: { overflow: 'hidden' },
    menuBackdrop: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: DARK.colors.canvas,
    },
    menuFull: { width: '100%', height: '100%' },
  })
