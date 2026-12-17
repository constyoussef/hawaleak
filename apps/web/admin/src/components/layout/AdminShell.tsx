"use client"

import Image from "next/image"
import { Languages, LogOut } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import {
  AppShell as Shell,
  Avatar,
  AvatarFallback,
  ToastProvider,
  type ShellLinkComponent,
  type ShellNavSection,
} from "@hawaleak/ui"
import { Link, usePathname } from "@/i18n/navigation"
import { logout } from "@/lib/actions/auth"
import type { StaffRole } from "@/lib/auth/roles"
import { NAV_GROUPS, isActive } from "./nav"
import { ThemeToggle } from "./ThemeToggle"

const ShellLink: ShellLinkComponent = ({ href, children, ...props }) => (
  <Link href={href} {...props}>
    {children}
  </Link>
)

interface AdminShellProps {
  email: string
  role: StaffRole
  /** Open claims + drafts, for the Reviews badge. */
  reviewsOpen?: number
  /** Disputed ownership transfers, for the Transfers badge. */
  transfersOpen?: number
  /** The API's RIDERS flag: shows the delivery nav entries. */
  ridersOn?: boolean
  children: React.ReactNode
}

export function AdminShell({ email, role, reviewsOpen = 0, transfersOpen = 0, ridersOn = false, children }: AdminShellProps) {
  const t = useTranslations("nav")
  const tRoles = useTranslations("roles")
  const pathname = usePathname()
  const locale = useLocale()
  const otherLocale = locale === "ar" ? "en" : "ar"

  const groups = NAV_GROUPS.filter((g) => g.roles.includes(role)).map((g) => ({
    ...g,
    items: g.items.filter((item) => item.flag !== 'riders' || ridersOn),
  }))
  // Most specific match wins (e.g. /entry/places over /entry).
  const current = groups
    .flatMap((g) => g.items)
    .filter((item) => isActive(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]

  const sections: ShellNavSection[] = groups.map((g) => ({
    key: g.key,
    label: t(g.key as Parameters<typeof t>[0]),
    items: g.items.map((item) => ({
      href: item.href,
      label: t(item.key as Parameters<typeof t>[0]),
      icon: item.icon,
      active: item.href === current?.href,
      badge: item.href === '/reviews' ? reviewsOpen : item.href === '/transfers' ? transfersOpen : undefined,
    })),
  }))

  const initials = email.slice(0, 2)
  const signOut = (compact: boolean) => (
    <form action={logout}>
      <button
        type="submit"
        aria-label={t("logout")}
        title={t("logout")}
        className="inline-flex size-9 items-center justify-center rounded-sm text-ink-2 transition-colors hover:bg-danger-soft hover:text-danger"
      >
        <LogOut className="size-4 rtl:-scale-x-100" aria-hidden />
        {compact ? null : <span className="sr-only">{t("logout")}</span>}
      </button>
    </form>
  )

  return (
    <ToastProvider closeLabel={t("closeNotice")}>
      <Shell
        brand={{
          name: t("brand"),
          sub: t("brandSub"),
          logo: <Image src="/logo.png" alt="" width={36} height={36} className="rounded-[10px]" priority />,
        }}
        sections={sections}
        title={current ? t(current.key as Parameters<typeof t>[0]) : t("brand")}
        link={ShellLink}
        labels={{
          navigation: t("navigation"),
          openMenu: t("openMenu"),
          closeMenu: t("closeMenu"),
          collapse: t("collapse"),
          expand: t("expand"),
          skipToContent: t("skipToContent"),
        }}
        actions={
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href={pathname}
              locale={otherLocale}
              className="inline-flex h-9 items-center gap-2 rounded-pill border border-separator px-3.5 text-sm font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
            >
              <Languages className="size-4" aria-hidden />
              <span lang={otherLocale}>{t("switchLocale")}</span>
            </Link>
          </div>
        }
        account={
          <div className="flex items-center gap-3 rounded-sm px-1 py-1">
            <Avatar className="size-9">
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{tRoles(role)}</p>
              <p className="truncate text-xs text-ink-2" dir="ltr">
                {email}
              </p>
            </div>
            {signOut(false)}
          </div>
        }
        accountCompact={
          <>
            <Avatar className="size-9" title={email}>
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            {signOut(true)}
          </>
        }
      >
        {children}
      </Shell>
    </ToastProvider>
  )
}
