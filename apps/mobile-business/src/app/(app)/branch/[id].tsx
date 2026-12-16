import { useCallback, useEffect, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useLocale } from '@hawaleak/i18n'
import type { OwnerPlace } from '@hawaleak/types'
import { useBranchText } from '@/i18n/branch'
import { useBusinessCore } from '@/i18n/businessCore'
import { AppText, Banner, Button, EmptyState } from '@/components/ui'
import { ContactSection } from '@/components/branch/ContactSection'
import { DetailsSection } from '@/components/branch/DetailsSection'
import { DoctorsSection } from '@/components/branch/DoctorsSection'
import { HoursSection } from '@/components/branch/HoursSection'
import { PhotosSection } from '@/components/branch/PhotosSection'
import { StatusSection } from '@/components/branch/StatusSection'
import { getBranch, useBranchSync } from '@/lib/ownerApi'
import { isAxiosError } from 'axios'
import { canEditBranch, roleLabel } from '@/lib/roles'
import { selectCurrent, useBusinessStore } from '@/store/useBusinessStore'
import { space, useTheme } from '@/theme'

function useHubText() {
  const b = useBranchText()
  const core = useBusinessCore()
  return { ...b.hub, back: b.common.back, retry: b.common.retry, loading: core.loading, save: b.save }
}

const isClinic = (p: OwnerPlace) =>
  p.category?.supportsDoctors === true || p.type === 'CLINIC'
const isRestaurant = (p: OwnerPlace) =>
  p.category?.slug === 'restaurant' || p.type === 'RESTAURANT'

/** One branch: open/closed, hours, contact, photos, details and (clinics) doctors. */
export default function BranchHub() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const HUB_TEXT = useHubText()
  const { locale } = useLocale()
  const { colors } = useTheme()
  const router = useRouter()
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const items = useBusinessStore((s) => s.items)
  const currentId = useBusinessStore((s) => s.currentId)
  const role = selectCurrent({ items, currentId })?.role
  const canEdit = role ? canEditBranch(role) : false
  const [place, setPlace] = useState<OwnerPlace | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const bump = useBranchSync((s) => s.bump)

  const load = useCallback(async () => {
    try {
      setPlace(await getBranch(id))
      setError(null)
    } catch (e) {
      const status = isAxiosError(e) ? e.response?.status : undefined
      setError(
        status === 404
          ? HUB_TEXT.save.notFound
          : status === 403
            ? HUB_TEXT.save.forbidden
            : HUB_TEXT.loadFailed,
      )
    }
  }, [id, HUB_TEXT.save.notFound, HUB_TEXT.save.forbidden, HUB_TEXT.loadFailed])
  useEffect(() => {
    void load()
  }, [load])

  /** A section saved: show the API's returned branch (refreshes the home list through the sync tick). */
  const onPlace = useCallback((p: OwnerPlace) => setPlace(p), [])

  if (!place) {
    return (
      <View style={{ flex: 1 }}>
        <BackBar onBack={goBack} />
        {error ? (
          <EmptyState icon="alert-circle-outline" title={error} description="">
            <Button label={HUB_TEXT.retry} onPress={() => void load()} />
          </EmptyState>
        ) : (
          <AppText
            variant="body"
            tone="ink2"
            center
            style={{ padding: space.xxl }}
          >
            {HUB_TEXT.loading}
          </AppText>
        )}
      </View>
    )
  }

  const shared = { place, onPlace, canEdit }
  return (
    <ScrollView
      contentContainerStyle={{
        padding: space.lg,
        gap: space.lg,
        paddingBottom: space.xxxl,
      }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.brandText}
          onRefresh={async () => {
            setRefreshing(true)
            await load()
            bump()
            setRefreshing(false)
          }}
        />
      }
    >
      <BackBar onBack={goBack} />
      <View style={{ gap: space.xs }}>
        <AppText variant="largeHeading" accessibilityRole="header">
          {place.nameAr || place.name}
        </AppText>
        {role ? (
          <AppText variant="bodySmall" tone="ink2">
            {roleLabel(role, locale)}
          </AppText>
        ) : null}
      </View>
      {!canEdit ? <Banner message={HUB_TEXT.readOnly} /> : null}
      <StatusSection {...shared} />
      <HoursSection {...shared} />
      <ContactSection {...shared} />
      <PhotosSection {...shared} showMenu={isRestaurant(place)} />
      <DetailsSection {...shared} />
      {isClinic(place) ? (
        <DoctorsSection placeId={place.id} canEdit={canEdit} />
      ) : null}
    </ScrollView>
  )
}

function BackBar({ onBack }: { onBack: () => void }) {
  const { colors } = useTheme()
  const HUB_TEXT = useHubText()
  const { isRTL } = useLocale()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={HUB_TEXT.back}
      onPress={onBack}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.xs,
        padding: space.sm,
        alignSelf: 'flex-start',
      }}
    >
      <Ionicons name={isRTL ? 'arrow-forward' : 'arrow-back'} size={20} color={colors.brandText} />
      <AppText variant="label" tone="brand">
        {HUB_TEXT.back}
      </AppText>
    </Pressable>
  )
}
