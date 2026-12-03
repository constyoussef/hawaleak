import { ArrowLeft } from "lucide-react"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { PlaceType, UserRole, type DoctorListResponse, type PlaceOwnerSummary } from "@hawaleak/types"
import { auth } from "@/auth"
import { Link } from "@/i18n/navigation"
import { isPlaceType } from "@/components/forms/formMap"
import { ApiError, apiFetch } from "@/lib/api"
import { ClaimCardSection } from "@/components/claims/ClaimCardSection"
import { DoctorsSection } from "@/components/doctors/DoctorsSection"
import arMessages from "@/messages/ar.json"
import { EditPlaceForm } from "./EditPlaceForm"

/** The API stores these as comma-separated strings; the forms want arrays. */
const ARRAY_FIELDS = ["services", "activities", "subscriptionSystems"] as const

async function getPlace(id: string) {
  try {
    return await apiFetch<Record<string, unknown>>(`/places/${encodeURIComponent(id)}`)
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
    return await apiFetch<PlaceOwnerSummary[]>(`/places/${encodeURIComponent(placeId)}/owners`)
  } catch {
    return null
  }
}

export default async function EditPlacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [place, session, t] = await Promise.all([
    getPlace(id),
    auth(),
    getTranslations("entry.edit"),
  ])
  if (!place || !isPlaceType(place.type)) notFound()
  // The owners endpoint is ADMIN-only; other staff would get a 403.
  const isAdmin = session?.user.role === UserRole.ADMIN
  const owners = isAdmin ? await getOwners(id) : null
  const placeName = String(place.nameAr || place.name)
  const doctors = place.type === PlaceType.CLINIC ? await getDoctors(id) : null

  // The API returns null for unset columns; the forms treat "unset" as absent.
  for (const [key, value] of Object.entries(place)) {
    if (value === null) delete place[key]
  }
  for (const field of ARRAY_FIELDS) {
    const value = place[field]
    if (typeof value === "string") place[field] = value ? value.split(",") : []
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 border-b border-border pb-4">
        <Link
          href="/entry/places"
          className="p-2 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground"
          aria-label={t("back")}
        >
          <ArrowLeft size={16} className="rtl:rotate-180" />
        </Link>
        <div>
          <h2 className="text-xl font-bold text-foreground">
            {t("title", { name: String(place.name) })}
          </h2>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
      </div>

      <ClaimCardSection
        placeId={id}
        placeName={placeName}
        owners={owners}
        card={arMessages.claim.card}
      />

      {doctors && (
        <DoctorsSection
          placeId={id}
          doctors={doctors}
          canDelete={isAdmin}
        />
      )}

      <EditPlaceForm
        id={id}
        type={place.type}
        place={place}
        canDelete={isAdmin}
      />
    </div>
  )
}
