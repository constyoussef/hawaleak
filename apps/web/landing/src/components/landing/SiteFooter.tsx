import Image from "next/image"
import type { LandingMessages, Locale } from "@/lib/landing"
import { Container } from "./ui"

export function SiteFooter({
  t,
  nav,
  brand,
  locale,
  base = "",
  path = "",
}: {
  t: LandingMessages["footer"]
  nav: LandingMessages["nav"]
  brand: string
  locale: Locale
  /** "" on the home page; "/ar" or "/en" on subpages. */
  base?: string
  /** Current subpage path, kept by the language switch. */
  path?: string
}) {
  const other: Locale = locale === "ar" ? "en" : "ar"
  const product = [
    { href: `${base}#discover`, label: nav.discover },
    { href: `${base}#how`, label: nav.how },
    { href: `${base}#business`, label: nav.business },
    { href: `${base}#about`, label: nav.about },
  ]
  return (
    <footer className="border-t border-separator bg-surface">
      <Container className="grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <a href={base ? `/${locale}` : "#top"} className="inline-flex items-center gap-2.5" aria-label={nav.home}>
            <Image src="/logo.png" alt="" width={36} height={36} className="rounded-[10px]" />
            <span className="text-xl font-bold text-ink">{brand}</span>
          </a>
          <p className="mt-4 max-w-xs text-[15px] leading-7 text-ink-2">{t.tagline}</p>
        </div>
        <nav aria-label={t.product}>
          <h2 className="text-sm font-semibold text-ink">{t.product}</h2>
          <ul className="mt-4 space-y-2.5">
            {product.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="text-[15px] text-ink-2 hover:text-ink">{l.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label={t.legal}>
          <h2 className="text-sm font-semibold text-ink">{t.legal}</h2>
          <ul className="mt-4 space-y-2.5">
            <li>
              <a href={`/${locale}/privacy`} className="text-[15px] text-ink-2 hover:text-ink">{t.privacy}</a>
            </li>
            <li>
              <a href="mailto:privacy@hawaleak.com" className="ltr-nums text-[15px] text-ink-2 hover:text-ink">privacy@hawaleak.com</a>
            </li>
            <li>
              <a href={`/${other}${path}`} hrefLang={other} lang={other} className="text-[15px] text-ink-2 hover:text-ink">{nav.language}</a>
            </li>
          </ul>
        </nav>
      </Container>
      <Container className="border-t border-separator py-6">
        <p className="text-sm text-ink-3">{t.rights}</p>
      </Container>
    </footer>
  )
}
