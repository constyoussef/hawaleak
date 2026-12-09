import { Hourglass } from "lucide-react"
import { useTranslations } from "next-intl"
import { EmptyState, PageHeader } from "@hawaleak/ui"

/** Stub for a screen that isn't built yet: says so plainly, shows no invented data. */
export function ComingSoon({ title, description }: { title: string; description: string }) {
  const t = useTranslations("common")
  return (
    <>
      <PageHeader title={title} description={description} />
      <EmptyState icon={<Hourglass />} title={t("comingSoon")} description={t("comingSoonHint")} />
    </>
  )
}
