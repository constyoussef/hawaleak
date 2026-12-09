"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"
import { Menu, X } from "lucide-react"
import type { LandingMessages, Locale } from "@/lib/landing"
import { cx } from "./ui"

interface SiteHeaderProps {
  locale: Locale
  nav: LandingMessages["nav"]
  brand: string
  ctaHref: string
  /** "" on the home page (anchors stay in-page); "/ar" or "/en" on subpages. */
  base?: string
  /** The current subpage path ("/privacy"), so the language switch stays on it. */
  path?: string
}

/** Sticky header: transparent over the hero, a solid hairline bar once scrolled. */
export function SiteHeader({ locale, nav, brand, ctaHref, base = "", path = "" }: SiteHeaderProps) {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const other: Locale = locale === "ar" ? "en" : "ar"

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false)
        menuButton.current?.focus()
      }
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [open])

  const links = [
    { href: `${base}#discover`, label: nav.discover },
    { href: `${base}#how`, label: nav.how },
    { href: `${base}#business`, label: nav.business },
    { href: `${base}#about`, label: nav.about },
  ]

  return (
    <header
      className={cx(
        "sticky top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-300",
        scrolled || open
          ? "border-b border-separator bg-canvas/90 backdrop-blur-md"
          : "border-b border-transparent bg-transparent",
      )}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-3 focus:z-50 focus:rounded-sm focus:bg-surface focus:px-3 focus:py-2"
      >
        {nav.skip}
      </a>
      <div className="mx-auto flex h-16 max-w-grid items-center gap-6 px-5 sm:px-8">
        <a href={base ? `/${locale}` : "#top"} aria-label={nav.home} className="flex items-center gap-2.5">
          <Image src="/logo.png" alt="" width={32} height={32} className="rounded-[9px]" priority />
          <span className="text-xl font-bold text-ink">{brand}</span>
        </a>

        <nav aria-label={nav.menu} className="ms-auto hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="rounded-pill px-3.5 py-2 text-[15px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="ms-auto flex items-center gap-2 lg:ms-0">
          <a
            href={`/${other}${path}`}
            hrefLang={other}
            lang={other}
            className="hidden rounded-pill px-3 py-2 text-sm font-medium text-ink-2 hover:text-ink sm:inline-flex"
          >
            {nav.language}
          </a>
          <a
            href={ctaHref}
            className="hidden min-h-10 items-center whitespace-nowrap rounded-pill bg-brand px-4 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-pressed sm:inline-flex"
          >
            {nav.cta}
          </a>
          <button
            ref={menuButton}
            type="button"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? nav.close : nav.menu}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex size-11 items-center justify-center rounded-pill text-ink hover:bg-surface-2 lg:hidden"
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      <div id="mobile-menu" hidden={!open} className="border-t border-separator lg:hidden">
        <nav aria-label={nav.menu} className="mx-auto flex max-w-grid flex-col px-5 py-3">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="flex min-h-12 items-center rounded-sm px-2 text-lg font-medium text-ink hover:bg-surface-2"
            >
              {l.label}
            </a>
          ))}
          <div className="mt-2 flex items-center gap-3 border-t border-separator pt-4">
            <a
              href={ctaHref}
              onClick={() => setOpen(false)}
              className="inline-flex min-h-12 flex-1 items-center justify-center rounded-pill bg-brand px-5 font-semibold text-on-brand"
            >
              {nav.cta}
            </a>
            <a
              href={`/${other}${path}`}
              hrefLang={other}
              lang={other}
              className="inline-flex min-h-12 items-center rounded-pill border border-separator px-5 font-medium text-ink"
            >
              {nav.language}
            </a>
          </div>
        </nav>
      </div>
    </header>
  )
}
