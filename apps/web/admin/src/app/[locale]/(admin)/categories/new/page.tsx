import { ArrowRight } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { Button, Card, CardContent, PageHeader } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { CategoryForm } from "@/components/categories/CategoryForm"

export default async function NewCategoryPage() {
  const t = await getTranslations("admin.categories")
  return (
    <>
      <PageHeader
        eyebrow={
          <Button asChild variant="link" size="sm" className="text-ink-2">
            <Link href="/categories">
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
          <CategoryForm />
        </CardContent>
      </Card>
    </>
  )
}
