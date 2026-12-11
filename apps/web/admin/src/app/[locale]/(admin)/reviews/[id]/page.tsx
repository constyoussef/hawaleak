import { ArrowRight } from "lucide-react"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { Button, PageHeader } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { BusinessPanel } from "@/components/reviews/BusinessPanel"
import { ReviewDetail } from "@/components/reviews/ReviewDetail"
import { getPlatformBusiness, getReviewDetail } from "@/lib/reviews"

export default async function ReviewDetailPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const [{ locale, id }, t] = await Promise.all([params, getTranslations("reviews")])
  const detail = await getReviewDetail(id)
  if (!detail) notFound()
  const business = await getPlatformBusiness(detail.business.id)
  const place = locale === "ar" ? detail.place.nameAr || detail.place.name : detail.place.name

  return (
    <>
      <PageHeader
        eyebrow={
          <Button asChild variant="link" size="sm" className="text-ink-2">
            <Link href={`/reviews?kind=${detail.kind}`}>
              <ArrowRight aria-hidden className="ltr:rotate-180" />
              {t("back")}
            </Link>
          </Button>
        }
        title={place}
        description={t(detail.kind === "draft" ? "detail.draftSubtitle" : "detail.claimSubtitle")}
      />
      <ReviewDetail initial={detail} businessSlot={business ? <BusinessPanel key={business.version} business={business} /> : null} />
    </>
  )
}
