import { ArrowRight } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { Button, PageHeader } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { PlaceTypeSelector } from "@/components/forms/PlaceTypeSelector"
import { isPlaceType } from "@/components/forms/formMap"
import { PlaceTypeIcon } from "@/components/places/PlaceTypeBadge"
import { NewPlaceForm } from "./NewPlaceForm"

export default async function NewPlacePage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>
}) {
  const { type } = await searchParams
  if (!isPlaceType(type)) return <PlaceTypeSelector />

  const [t, tTypes] = await Promise.all([getTranslations("entry.new"), getTranslations("placeTypes")])
  return (
    <>
      <PageHeader
        eyebrow={
          <span className="inline-flex items-center gap-2">
            <PlaceTypeIcon type={type} className="size-6 rounded-xs [&_svg]:size-3.5" />
            {tTypes(type)}
          </span>
        }
        title={t("title")}
        description={t("subtitle")}
        actions={
          <Button asChild variant="secondary" size="sm">
            <Link href="/entry/places/new">
              <ArrowRight aria-hidden className="ltr:rotate-180" />
              {t("changeType")}
            </Link>
          </Button>
        }
      />
      <NewPlaceForm type={type} />
    </>
  )
}
