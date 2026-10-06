import { getTranslations } from "next-intl/server"
import { ComingSoon } from "@/components/ui/ComingSoon"

export default async function SettingsPage() {
  const t = await getTranslations("admin.settings")
  return <ComingSoon title={t("title")} description={t("subtitle")} />
}
