import { ArrowRight, DoorOpen, Layers, MapPin, Store, Archive } from "lucide-react"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { UserRole } from "@hawaleak/types"
import { Badge, Button, PageHeader } from "@hawaleak/ui"
import { auth } from "@/auth"
import { Link } from "@/i18n/navigation"
import { ArchivePanel } from "@/components/buildings/ArchivePanel"
import { BuildingForm } from "@/components/buildings/BuildingForm"
import { EntrancesSection } from "@/components/buildings/EntrancesSection"
import { FloorsSection } from "@/components/buildings/FloorsSection"
import { LinkedPlacesSection } from "@/components/buildings/LinkedPlacesSection"
import { LocationState } from "@/components/forms/shared/LocationState"
import { FormSection } from "@/components/ui/FormSection"
import { getBuilding } from "@/lib/buildings"
import { buildingTitle } from "@/lib/buildings/display"

export default async function BuildingPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params
  const [building, session, t] = await Promise.all([getBuilding(id), auth(), getTranslations("buildings")])
  if (!building) notFound()
  // UX only: the API rejects archive and restore from non-admins regardless.
  const isAdmin = session?.user.role === UserRole.ADMIN

  return (
    <div className="space-y-4">
      <PageHeader
        className="mb-2"
        eyebrow={
          <Button asChild variant="link" size="sm" className="text-ink-2">
            <Link href="/entry/buildings">
              <ArrowRight aria-hidden className="ltr:rotate-180" />
              {t("back")}
            </Link>
          </Button>
        }
        title={buildingTitle(building, locale, t("unnamed"))}
        description={building.archivedAt ? <Badge tone="neutral">{t("list.archivedBadge")}</Badge> : undefined}
      />

      <FormSection title={t("sections.details")} icon={<MapPin />}>
        <BuildingForm building={building} entrances={building.entrances} />
        <LocationState
          place={{
            locationSource: building.locationSource,
            locationVersion: building.locationVersion,
            location: { status: building.locationStatus, accuracyM: building.locationAccuracyM, verifiedAt: building.locationVerifiedAt },
          }}
        />
      </FormSection>

      <FormSection title={t("sections.entrances")} icon={<DoorOpen />}>
        <EntrancesSection buildingId={building.id} buildingPoint={{ lat: building.lat, lng: building.lng }} entrances={building.entrances} places={building.places} />
      </FormSection>

      <FormSection title={t("sections.floors")} icon={<Layers />}>
        <FloorsSection buildingId={building.id} floors={building.floors} places={building.places} />
      </FormSection>

      <FormSection title={t("sections.places", { count: building.places.length })} icon={<Store />}>
        <LinkedPlacesSection places={building.places} floors={building.floors} entrances={building.entrances} />
      </FormSection>

      {isAdmin && (
        <FormSection title={t("sections.archive")} icon={<Archive />} defaultOpen={Boolean(building.archivedAt)}>
          <ArchivePanel id={building.id} archived={Boolean(building.archivedAt)} places={building.places} />
        </FormSection>
      )}
    </div>
  )
}
