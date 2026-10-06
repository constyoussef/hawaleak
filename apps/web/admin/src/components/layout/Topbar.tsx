"use client"

import { Languages } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { Link, usePathname } from "@/i18n/navigation"
import { NAV_GROUPS, isActive } from "./nav"

export const Topbar: React.FC = () => {
  const t = useTranslations("nav")
  const pathname = usePathname()
  const locale = useLocale()
  const otherLocale = locale === "ar" ? "en" : "ar"

  // Most specific nav item wins (e.g. /entry/places over /entry).
  const current = NAV_GROUPS.flatMap((g) => g.items)
    .filter((item) => isActive(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]

  return (
    <header className="h-16 border-b border-border bg-card/50 backdrop-blur px-6 flex items-center justify-between">
      <h2 className="font-bold text-lg text-foreground">
        {current ? t(current.key) : t("brand")}
      </h2>

      <Link
        href={pathname}
        locale={otherLocale}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <Languages size={14} />
        <span>{t("switchLocale")}</span>
      </Link>
    </header>
  )
}
