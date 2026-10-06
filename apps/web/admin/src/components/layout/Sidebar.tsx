"use client"

import { LogOut } from "lucide-react"
import { useTranslations } from "next-intl"
import { Link, usePathname } from "@/i18n/navigation"
import { logout } from "@/lib/actions/auth"
import type { StaffRole } from "@/lib/auth/roles"
import { NAV_GROUPS, isActive } from "./nav"

interface SidebarProps {
  email: string
  role: StaffRole
}

export const Sidebar: React.FC<SidebarProps> = ({ email, role }) => {
  const t = useTranslations("nav")
  const tRoles = useTranslations("roles")
  const pathname = usePathname()

  return (
    <aside className="w-64 shrink-0 border-e border-border bg-card text-card-foreground flex flex-col justify-between p-4 min-h-screen">
      <div>
        <div className="flex items-center gap-3 px-3 py-4 mb-4 border-b border-border">
          <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center font-bold text-lg">
            H
          </div>
          <div>
            <h1 className="font-bold text-base leading-tight">{t("brand")}</h1>
            <span className="text-xs text-muted-foreground">{t("brandSub")}</span>
          </div>
        </div>

        <nav className="space-y-6">
          {NAV_GROUPS.filter((g) => g.roles.includes(role)).map((group) => (
            <div key={group.key} className="space-y-1">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {t(group.key)}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon
                const active = isActive(pathname, item.href)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    }`}
                  >
                    <Icon size={18} />
                    <span>{t(item.key)}</span>
                  </Link>
                )
              })}
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-border pt-4">
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-muted/40">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 shrink-0 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs uppercase">
              {email.slice(0, 2)}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">{tRoles(role)}</p>
              <p className="text-[10px] text-muted-foreground truncate" dir="ltr">
                {email}
              </p>
            </div>
          </div>
          <form action={logout}>
            <button
              type="submit"
              className="p-1.5 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
              title={t("logout")}
              aria-label={t("logout")}
            >
              <LogOut size={16} className="rtl:rotate-180" />
            </button>
          </form>
        </div>
      </div>
    </aside>
  )
}
