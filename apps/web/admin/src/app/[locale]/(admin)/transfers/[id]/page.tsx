import { ArrowRight } from "lucide-react"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { Button, PageHeader } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { TransferDetail } from "@/components/transfers/TransferDetail"
import { getTransferDetail } from "@/lib/transfers"

export default async function TransferDetailPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const [{ locale, id }, t] = await Promise.all([params, getTranslations("transfers")])
  const detail = await getTransferDetail(id)
  if (!detail) notFound()
  const business = locale === "ar" ? detail.business.nameAr || detail.business.name : detail.business.name

  return (
    <>
      <PageHeader
        eyebrow={
          <Button asChild variant="link" size="sm" className="text-ink-2">
            <Link href="/transfers">
              <ArrowRight aria-hidden className="ltr:rotate-180" />
              {t("back")}
            </Link>
          </Button>
        }
        title={business}
        description={t("detailSubtitle")}
      />
      <TransferDetail initial={detail} />
    </>
  )
}
