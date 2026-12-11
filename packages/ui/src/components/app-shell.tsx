"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react"
import { cn } from "@hawaleak/utils"

export interface ShellNavItem {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>
  active?: boolean
  /** Pending-work count shown at the end of the item; hidden when 0 or unset. */
  badge?: number
}

export interface ShellNavSection {
  key: string
  label?: string
  items: ShellNavItem[]
}

/** The app's router link (e.g. next-intl's Link). Defaults to <a>. */
export type ShellLinkComponent = React.ComponentType<{
  href: string
  className?: string
  title?: string
  "aria-label"?: string
  "aria-current"?: "page"
  onClick?: () => void
  children: React.ReactNode
}>

export interface AppShellLabels {
  navigation: string
  openMenu: string
  closeMenu: string
  collapse: string
  expand: string
  skipToContent: string
}

export interface AppShellProps {
  brand: { name: string; sub?: string; logo: React.ReactNode }
  sections: ShellNavSection[]
  /** Heading of the current page, shown in the top bar. */
  title: React.ReactNode
  /** End of the top bar: locale switch, user menu, … */
  actions?: React.ReactNode
  /** Bottom of the full sidebar and drawer (account, sign-out). */
  account?: React.ReactNode
  /** Bottom of the collapsed rail (e.g. just the avatar). */
  accountCompact?: React.ReactNode
  labels: AppShellLabels
  link?: ShellLinkComponent
  children: React.ReactNode
}

const RAIL_KEY = "hk-shell-rail"

const Anchor: ShellLinkComponent = ({ children, ...props }) => <a {...props}>{children}</a>

/**
 * Admin-style shell: sidebar (≥ lg) that collapses to an icon rail, and a
 * drawer below lg. RTL-aware through logical properties.
 */
export function AppShell({ brand, sections, title, actions, account, accountCompact, labels, link = Anchor, children }: AppShellProps) {
  const [rail, setRail] = React.useState(false)
  const [drawer, setDrawer] = React.useState(false)

  React.useEffect(() => {
    setRail(window.localStorage.getItem(RAIL_KEY) === "1")
  }, [])

  const toggleRail = () => {
    setRail((v) => {
      window.localStorage.setItem(RAIL_KEY, v ? "0" : "1")
      return !v
    })
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink lg:flex">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-3 focus:z-[70] focus:rounded-sm focus:bg-surface focus:px-3 focus:py-2 focus:shadow-overlay"
      >
        {labels.skipToContent}
      </a>

      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-e border-separator bg-surface transition-[width] duration-200 lg:flex",
          rail ? "w-[76px]" : "w-64",
        )}
      >
        <SidebarBody brand={brand} sections={sections} rail={rail} link={link} labels={labels} />
        <div className={cn("border-t border-separator p-3", rail && "flex flex-col items-center gap-2")}>
          {rail ? accountCompact : account}
          <button
            type="button"
            onClick={toggleRail}
            aria-label={rail ? labels.expand : labels.collapse}
            title={rail ? labels.expand : labels.collapse}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-sm px-2.5 text-sm text-ink-2 hover:bg-surface-2 hover:text-ink",
              rail ? "justify-center" : "mt-2 w-full",
            )}
          >
            {rail ? <PanelLeftOpen className="size-[18px] rtl:-scale-x-100" aria-hidden /> : <PanelLeftClose className="size-[18px] rtl:-scale-x-100" aria-hidden />}
            {rail ? null : <span>{labels.collapse}</span>}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-separator bg-canvas/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <DialogPrimitive.Root open={drawer} onOpenChange={setDrawer}>
            <DialogPrimitive.Trigger
              aria-label={labels.openMenu}
              className="-ms-2 inline-flex size-10 items-center justify-center rounded-pill text-ink hover:bg-surface-2 lg:hidden"
            >
              <Menu className="size-5" aria-hidden />
            </DialogPrimitive.Trigger>
            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-ink/40 animate-hk-fade-in lg:hidden" />
              <DialogPrimitive.Content
                aria-describedby={undefined}
                className="fixed inset-y-0 start-0 z-50 flex w-[min(300px,85vw)] flex-col bg-surface shadow-overlay animate-hk-slide-in-start lg:hidden"
              >
                <DialogPrimitive.Title className="sr-only">{labels.navigation}</DialogPrimitive.Title>
                <DialogPrimitive.Close
                  aria-label={labels.closeMenu}
                  className="absolute end-3 top-3.5 inline-flex size-9 items-center justify-center rounded-pill text-ink-2 hover:bg-surface-2"
                >
                  <X className="size-5" aria-hidden />
                </DialogPrimitive.Close>
                <SidebarBody brand={brand} sections={sections} rail={false} link={link} labels={labels} onNavigate={() => setDrawer(false)} />
                {account ? <div className="border-t border-separator p-3">{account}</div> : null}
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>

          <h2 className="min-w-0 truncate text-lg font-bold text-ink">{title}</h2>
          {actions ? <div className="ms-auto flex items-center gap-2">{actions}</div> : null}
        </header>

        <main id="main" tabIndex={-1} className="flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  )
}

function SidebarBody({
  brand,
  sections,
  rail,
  link: Link,
  labels,
  onNavigate,
}: {
  brand: AppShellProps["brand"]
  sections: ShellNavSection[]
  rail: boolean
  link: ShellLinkComponent
  labels: AppShellLabels
  onNavigate?: () => void
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={cn("flex h-16 shrink-0 items-center gap-3 border-b border-separator", rail ? "justify-center px-2" : "px-4")}>
        <span className="shrink-0">{brand.logo}</span>
        {rail ? null : (
          <div className="min-w-0">
            <p className="truncate font-bold leading-tight text-ink">{brand.name}</p>
            {brand.sub ? <p className="truncate text-xs text-ink-2">{brand.sub}</p> : null}
          </div>
        )}
      </div>
      <nav aria-label={labels.navigation} className={cn("flex-1 space-y-6 overflow-y-auto py-4", rail ? "px-2" : "px-3")}>
        {sections.map((section) => (
          <div key={section.key}>
            {section.label && !rail ? <p className="px-3 pb-2 text-xs font-semibold text-ink-3">{section.label}</p> : null}
            {section.label && rail ? <div aria-hidden className="mx-3 mb-2 h-px bg-separator" /> : null}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={item.active ? "page" : undefined}
                      aria-label={rail ? item.label : undefined}
                      title={rail ? item.label : undefined}
                      className={cn(
                        "flex h-10 items-center gap-3 rounded-sm text-[15px] font-medium transition-colors",
                        rail ? "justify-center" : "px-3",
                        item.active ? "bg-brand-soft text-brand-text" : "text-ink-2 hover:bg-surface-2 hover:text-ink",
                      )}
                    >
                      <Icon className="size-[18px] shrink-0" aria-hidden />
                      {rail ? null : <span className="truncate">{item.label}</span>}
                      {rail || !item.badge ? null : (
                        <span className="ms-auto inline-flex min-w-5 items-center justify-center rounded-pill bg-brand px-1.5 text-xs font-semibold tabular-nums text-on-brand">
                          {item.badge > 99 ? "99+" : item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  )
}
