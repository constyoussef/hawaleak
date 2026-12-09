import { ArrowRight } from "lucide-react"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { Button, Card, CardContent, PageHeader } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { AttributesEditor } from "@/components/categories/AttributesEditor"
import { CategoryIcon } from "@/components/categories/CategoryBadge"
import { CategoryForm } from "@/components/categories/CategoryForm"
import { getAllCategories } from "@/lib/categories"

export default async function EditCategoryPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const [{ locale, id }, t, categories] = await Promise.all([
    params,
    getTranslations("admin.categories"),
    getAllCategories(),
  ])
  const category = categories.find((c) => c.id === id)
  if (!category) notFound()
  const name = locale === "ar" ? category.nameAr : category.nameEn

  return (
    <div className="space-y-8">
      <PageHeader
        className="mb-0"
        eyebrow={
          <Button asChild variant="link" size="sm" className="text-ink-2">
            <Link href="/categories">
              <ArrowRight aria-hidden className="ltr:rotate-180" />
              {t("back")}
            </Link>
          </Button>
        }
        title={
          <span className="inline-flex items-center gap-3">
            <CategoryIcon category={category} />
            {name}
          </span>
        }
        description={t("placeCount", { count: category.placeCount })}
      />
      {category.legacyType && <p className="rounded-md bg-surface-2 px-4 py-3 text-sm text-ink-2">{t("builtInHint")}</p>}
      <Card>
        <CardContent className="pt-6">
          <CategoryForm category={category} />
        </CardContent>
      </Card>
      <AttributesEditor categoryId={category.id} attributes={category.attributes} />
    </div>
  )
}
