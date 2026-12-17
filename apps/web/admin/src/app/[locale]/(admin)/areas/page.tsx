import { Map as MapIcon, Pencil, Plus } from "lucide-react"
import { getTranslations } from "next-intl/server"
import {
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
import { AreaStatusBadge } from "@/components/areas/AreaStatusPanel"
import { getAreas, placeTotal } from "@/lib/areas"

export default async function AreasPage({ params }: { params: Promise<{ locale: string }> }) {
  const [{ locale }, t, areas] = await Promise.all([params, getTranslations("admin.areas"), getAreas()])
  const date = new Intl.DateTimeFormat(
    locale === "ar" ? "ar-EG-u-nu-latn-ca-gregory" : "en-GB-u-nu-latn",
    { dateStyle: "medium" },
  )

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          <Button asChild>
            <Link href="/areas/new">
              <Plus aria-hidden />
              {t("add")}
            </Link>
          </Button>
        }
      />
      {areas.length === 0 ? (
        <EmptyState icon={<MapIcon />} title={t("empty")} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{t("table.name")}</TableHead>
              <TableHead>{t("table.status")}</TableHead>
              <TableHead>{t("table.places")}</TableHead>
              <TableHead>{t("table.radius")}</TableHead>
              <TableHead>{t("table.launched")}</TableHead>
              <TableHead className="w-16">
                <span className="sr-only">{t("table.edit")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {areas.map((a) => {
              const name = locale === "ar" ? a.nameAr : a.nameEn
              return (
                <TableRow key={a.id}>
                  <TableCell className="min-w-56">
                    <Link href={`/areas/${a.id}`} className="font-semibold text-ink hover:text-brand-text hover:underline">
                      {name}
                    </Link>
                    <span dir="ltr" className="block font-mono text-[13px] text-ink-2">
                      {a.slug}
                    </span>
                  </TableCell>
                  <TableCell>
                    <AreaStatusBadge status={a.status} />
                  </TableCell>
                  <TableCell className="tabular-nums">{placeTotal(a)}</TableCell>
                  <TableCell className="tabular-nums">{t("km", { value: a.radiusKm })}</TableCell>
                  <TableCell className="text-ink-2">{a.launchedAt ? date.format(new Date(a.launchedAt)) : "—"}</TableCell>
                  <TableCell>
                    <Link
                      href={`/areas/${a.id}`}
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
