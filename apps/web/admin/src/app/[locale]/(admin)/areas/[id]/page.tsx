import { ArrowRight } from "lucide-react"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { Button, Card, CardContent, PageHeader } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { AreaForm } from "@/components/areas/AreaForm"
import { AreaStatusPanel } from "@/components/areas/AreaStatusPanel"
import { getAreaCoverage, getAreas, placeTotal } from "@/lib/areas"

export default async function EditAreaPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const [{ locale, id }, t, areas] = await Promise.all([params, getTranslations("admin.areas"), getAreas()])
  const area = areas.find((a) => a.id === id)
  if (!area) notFound()
  const coverage = await getAreaCoverage(id)

  return (
    <div className="space-y-8">
      <PageHeader
        className="mb-0"
        eyebrow={
          <Button asChild variant="link" size="sm" className="text-ink-2">
            <Link href="/areas">
              <ArrowRight aria-hidden className="ltr:rotate-180" />
              {t("back")}
            </Link>
          </Button>
        }
        title={locale === "ar" ? area.nameAr : area.nameEn}
        description={t("placeCount", { count: placeTotal(area) })}
      />
      <AreaStatusPanel coverage={coverage} />
      <Card>
        <CardContent className="pt-6">
          <AreaForm area={area} others={areas} />
        </CardContent>
      </Card>
    </div>
  )
}
