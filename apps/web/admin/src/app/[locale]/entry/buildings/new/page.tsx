import { ArrowRight } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { Button, PageHeader } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { BuildingForm } from "@/components/buildings/BuildingForm"

export default async function NewBuildingPage({ searchParams }: { searchParams: Promise<{ lat?: string; lng?: string }> }) {
  const [{ lat, lng }, t] = await Promise.all([searchParams, getTranslations("buildings")])
  return (
    <>
      <PageHeader
        eyebrow={
          <Button asChild variant="link" size="sm" className="text-ink-2">
            <Link href="/entry/buildings">
              <ArrowRight aria-hidden className="ltr:rotate-180" />
              {t("back")}
            </Link>
          </Button>
        }
        title={t("new.title")}
        description={t("new.subtitle")}
      />
      {/* From the place form's "new building" link: the place's point is the start. */}
      <BuildingForm start={{ lat, lng }} />
    </>
  )
}
