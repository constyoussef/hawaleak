import { Pencil, Plus, Shapes } from "lucide-react"
import { getTranslations } from "next-intl/server"
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { CategoryIcon } from "@/components/categories/CategoryBadge"
import { getAllCategories } from "@/lib/categories"

export default async function CategoriesPage({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, t, categories] = await Promise.all([
    params,
    getTranslations("admin.categories"),
    getAllCategories(),
  ])
  const sorted = [...categories].sort((a, b) => a.sort - b.sort)

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          <Button asChild>
            <Link href="/categories/new">
              <Plus aria-hidden />
              {t("add")}
            </Link>
          </Button>
        }
      />
      {sorted.length === 0 ? (
        <EmptyState icon={<Shapes />} title={t("empty")} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t("table.name")}</TableHead>
              <TableHead>{t("table.places")}</TableHead>
              <TableHead>{t("table.attributes")}</TableHead>
              <TableHead>{t("table.status")}</TableHead>
              <TableHead className="w-16">
                <span className="sr-only">{t("table.edit")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((c) => {
              const name = locale === "ar" ? c.nameAr : c.nameEn
              return (
                <TableRow key={c.id} className={c.active ? undefined : "text-ink-2"}>
                  <TableCell className="min-w-56">
                    <span className="flex items-center gap-3">
                      <CategoryIcon category={c} className="size-9 [&_svg]:size-[18px]" />
                      <span>
                        <Link href={`/categories/${c.id}`} className="font-semibold text-ink hover:text-brand-text hover:underline">
                          {name}
                        </Link>
                        <span dir="ltr" className="block font-mono text-[13px] text-ink-2">
                          {c.slug}
                        </span>
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="tabular-nums">{c.placeCount}</TableCell>
                  <TableCell className="tabular-nums">{c.attributes.filter((a) => a.active).length}</TableCell>
                  <TableCell>
                    <span className="flex flex-wrap gap-1.5">
                      <Badge tone={c.active ? "success" : "neutral"}>{t(c.active ? "active" : "inactive")}</Badge>
                      {c.legacyType && <Badge tone="outline">{t("builtIn")}</Badge>}
                      {c.supportsDoctors && <Badge tone="info">{t("doctors")}</Badge>}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/categories/${c.id}`}
                      className="inline-flex size-9 items-center justify-center rounded-sm text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
                      aria-label={`${t("table.edit")}: ${name}`}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </Link>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
    </>
  )
}
