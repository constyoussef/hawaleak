import { ArrowLeft } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { PlaceTypeSelector } from "@/components/forms/PlaceTypeSelector"
import { isPlaceType } from "@/components/forms/formMap"
import { NewPlaceForm } from "./NewPlaceForm"

export default async function NewPlacePage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>
}) {
  const { type } = await searchParams
  if (!isPlaceType(type)) return <PlaceTypeSelector />

  const t = await getTranslations("entry.new")
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div>
          <h2 className="text-xl font-bold text-foreground">{t("title")}</h2>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Link
          href="/entry/places/new"
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-card text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft size={14} className="rtl:rotate-180" />
          <span>{t("changeType")}</span>
        </Link>
      </div>
      <NewPlaceForm type={type} />
    </div>
  )
}
