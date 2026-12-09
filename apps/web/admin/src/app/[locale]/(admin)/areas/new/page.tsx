import { ArrowRight } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { Button, Card, CardContent, PageHeader } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { AreaForm } from "@/components/areas/AreaForm"
import { getAreas } from "@/lib/areas"

export default async function NewAreaPage() {
  const [t, areas] = await Promise.all([getTranslations("admin.areas"), getAreas()])
  return (
    <>
      <PageHeader
        eyebrow={
          <Button asChild variant="link" size="sm" className="text-ink-2">
            <Link href="/areas">
              <ArrowRight aria-hidden className="ltr:rotate-180" />
              {t("back")}
            </Link>
          </Button>
        }
        title={t("newTitle")}
        description={t("newSubtitle")}
      />
      <Card>
        <CardContent className="pt-6">
          <AreaForm others={areas} />
        </CardContent>
      </Card>
    </>
  )
}
