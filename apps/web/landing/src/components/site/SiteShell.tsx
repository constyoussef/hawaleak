import { SiteFooter } from "@/components/landing/SiteFooter"
import { SiteHeader } from "@/components/landing/SiteHeader"
import { landingMessages, type Locale } from "@/lib/landing"

export const brandName = (locale: Locale) => (locale === "ar" ? "حواليك" : "Hawaleak")

/**
 * Header, main and footer for every page other than the home page. Nav
 * anchors point back to the home sections; the language switch keeps `path`.
 */
export function SiteShell({ locale, path, children }: { locale: Locale; path: string; children: React.ReactNode }) {
  const t = landingMessages(locale)
  const base = `/${locale}`
  const brand = brandName(locale)
  return (
    <>
      <SiteHeader locale={locale} nav={t.nav} brand={brand} ctaHref={`${base}#beta`} base={base} path={path} />
      <main id="main" className="min-h-[60vh]">
        {children}
      </main>
      <SiteFooter t={t.footer} nav={t.nav} brand={brand} locale={locale} base={base} path={path} />
    </>
  )
}
