import { getFormatter, getTranslations } from "next-intl/server"
import type { MfaStatus } from "@hawaleak/types"
import { PageHeader } from "@hawaleak/ui"
import { MfaSettings } from "@/components/mfa/MfaSettings"
import { apiFetch } from "@/lib/api"

export default async function SettingsPage() {
  const [t, format] = await Promise.all([getTranslations("admin.settings"), getFormatter()])
  const { data: status } = await apiFetch<{ data: MfaStatus }>("/auth/mfa")
  const since = status.enabledAt ? format.dateTime(new Date(status.enabledAt), { dateStyle: "medium" }) : null

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <MfaSettings status={status} since={since} />
    </>
  )
}
