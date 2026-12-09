import { ArrowRight } from "lucide-react"
import { getTranslations } from "next-intl/server"
import { Button, PageHeader } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { CategoryIcon } from "@/components/categories/CategoryBadge"
import { CategorySelector } from "@/components/forms/CategorySelector"
import { findCategory, getCategories } from "@/lib/categories"
import { NewPlaceForm } from "./NewPlaceForm"

export default async function NewPlacePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  // `type` is the pre-M1.2 link (?type=RESTAURANT); it still opens the right form.
  searchParams: Promise<{ category?: string; type?: string }>
}) {
  const [{ locale }, ref, categories] = await Promise.all([params, searchParams, getCategories()])
  const category = findCategory(categories, ref)
  if (!category) return <CategorySelector categories={categories} />

  const t = await getTranslations("entry.new")
  return (
    <>
      <PageHeader
        eyebrow={
          <span className="inline-flex items-center gap-2">
            <CategoryIcon category={category} className="size-6 rounded-xs [&_svg]:size-3.5" />
            {locale === "ar" ? category.nameAr : category.nameEn}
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
      <NewPlaceForm categories={categories} categoryId={category.id} />
    </>
  )
}
