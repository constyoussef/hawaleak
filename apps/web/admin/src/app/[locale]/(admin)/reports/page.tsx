import { getTranslations } from "next-intl/server"
import { ComingSoon } from "@/components/ui/ComingSoon"

export default async function ReportsPage() {
  const t = await getTranslations("admin.reports")
  return <ComingSoon title={t("title")} description={t("subtitle")} />
}
