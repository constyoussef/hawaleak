import { ArrowRight, History } from 'lucide-react'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import {
  UserRole,
  type DoctorListResponse,
  type PlaceCategory,
  type PlaceOwnerSummary,
} from '@hawaleak/types'
import { Button, PageHeader } from '@hawaleak/ui'
import { auth } from '@/auth'
import { Link } from '@/i18n/navigation'
import { CategoryBadge } from '@/components/categories/CategoryBadge'
import { PlaceStatusBadge } from '@/components/places/PlaceStatusBadge'
import { ApiError, apiFetch } from '@/lib/api'
import { getCategories } from '@/lib/categories'
import { getAreas } from '@/lib/areas'
import { getBuilding } from '@/lib/buildings'
import { ClaimCardSection } from '@/components/claims/ClaimCardSection'
import { BusinessPanel } from '@/components/reviews/BusinessPanel'
import { getPlatformBusiness } from '@/lib/reviews'
import { DoctorsSection } from '@/components/doctors/DoctorsSection'
import arMessages from '@/messages/ar.json'
import { EditPlaceForm } from './EditPlaceForm'

async function getPlace(id: string) {
  try {
    return await apiFetch<Record<string, unknown>>(
      `/places/${encodeURIComponent(id)}`,
    )
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

async function getDoctors(placeId: string) {
  const res = await apiFetch<DoctorListResponse>(
    `/doctors?placeId=${encodeURIComponent(placeId)}&pageSize=50`,
  )
  return res.items
}

async function getOwners(placeId: string): Promise<PlaceOwnerSummary[] | null> {
  // A failure here must not take down the whole place page; the section then
  // shows the neutral "unknown" state.
  try {
    return await apiFetch<PlaceOwnerSummary[]>(
      `/places/${encodeURIComponent(placeId)}/owners`,
    )
  } catch {
    return null
  }
}

export default async function EditPlacePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const [place, session, t, categories] = await Promise.all([
    getPlace(id),
    auth(),
    getTranslations('entry.edit'),
    getCategories(),
  ])
  if (!place || typeof place.categoryId !== 'string') notFound()
  const category = place.category as PlaceCategory
  // The owners endpoint is ADMIN-only; other staff would get a 403.
  const isAdmin = session?.user.role === UserRole.ADMIN
  const owners = isAdmin ? await getOwners(id) : null
  // Platform moderation of the owning business (ADMIN only; null for staff-created places).
  const business =
    isAdmin && typeof place.businessId === 'string'
      ? await getPlatformBusiness(place.businessId)
      : null
  const placeName = String(place.nameAr || place.name)
  const doctors = category.supportsDoctors ? await getDoctors(id) : null

  // The building the place is in (BL1.5b) and its area's slug for the picker's search.
  const [building, areaSlug] = await Promise.all([
    typeof place.buildingId === 'string' ? getBuilding(place.buildingId) : null,
    getAreas()
      .then((areas) => areas.find((a) => a.id === place.areaId)?.slug ?? null)
      .catch(() => null),
  ])

  // The API returns null for unset columns; the forms treat "unset" as absent.
  for (const [key, value] of Object.entries(place)) {
    if (value === null) delete place[key]
  }

  return (
    <div className="space-y-4">
      <PageHeader
        className="mb-2"
        eyebrow={
          <Button asChild variant="link" size="sm" className="text-ink-2">
            <Link href="/entry/places">
              <ArrowRight aria-hidden className="ltr:rotate-180" />
              {t('back')}
            </Link>
          </Button>
        }
        title={String(place.name)}
        actions={
          isAdmin ? (
            <Button asChild variant="secondary">
              <Link href={`/entry/places/${id}/history`}>
                <History aria-hidden />
                {t('history')}
              </Link>
            </Button>
          ) : undefined
        }
        description={
          <span className="mt-1 flex flex-wrap items-center gap-2">
            <CategoryBadge category={category} />
            <PlaceStatusBadge
              status={
                typeof place.entryStatus === 'string'
                  ? place.entryStatus
                  : undefined
              }
            />
            {place.nameAr ? (
              <span lang="ar" className="text-ink-2">
                {String(place.nameAr)}
              </span>
            ) : null}
          </span>
        }
      />

      <ClaimCardSection
        placeId={id}
        placeName={placeName}
        owners={owners}
        card={arMessages.claim.card}
      />

      {business && <BusinessPanel key={business.version} business={business} />}

      {doctors && (
        <DoctorsSection placeId={id} doctors={doctors} canDelete={isAdmin} />
      )}

      <EditPlaceForm
        id={id}
        categories={categories}
        categoryId={place.categoryId}
        hasDoctors={Boolean(doctors?.length)}
        name={String(place.name)}
        place={place}
        canDelete={isAdmin}
        initialBuilding={building}
        areaSlug={areaSlug}
      />
    </div>
  )
}
