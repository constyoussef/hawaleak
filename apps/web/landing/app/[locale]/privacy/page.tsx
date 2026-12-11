import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Mail, ShieldCheck } from "lucide-react"
import { Container } from "@/components/landing/ui"
import { SiteShell } from "@/components/site/SiteShell"
import { isLocale, type Locale } from "@/lib/landing"
import ar from "../../../messages/ar.json"
import en from "../../../messages/en.json"

const SECTIONS = ["location", "consumers", "usage", "owners", "staff", "public", "photos", "hosting", "contact"] as const
const CONTACT_EMAIL = "privacy@hawaleak.com"

// Messages are read directly (not via next-intl's getTranslations) because the
// next-intl plugin is not picked up under Turbopack in dev.
const MESSAGES: Record<Locale, typeof ar.privacy> = { en: en.privacy, ar: ar.privacy }

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const t = MESSAGES[locale]
  return {
    // metaTitle already carries the brand; skip the layout's "— Hawaleak" template.
    title: { absolute: t.metaTitle },
    description: t.metaDescription,
    alternates: { canonical: `/${locale}/privacy`, languages: { ar: "/ar/privacy", en: "/en/privacy" } },
    openGraph: { title: t.metaTitle, description: t.metaDescription, url: `/${locale}/privacy` },
  }
}

export default async function PrivacyPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const t = MESSAGES[locale]

  return (
    <SiteShell locale={locale} path="/privacy">
      <header className="border-b border-separator bg-surface">
        <Container className="py-14 sm:py-20">
          <div className="max-w-reading">
            <p className="flex items-center gap-2 text-sm font-semibold text-brand-text">
              <ShieldCheck aria-hidden className="size-4" />
              {t.kicker}
            </p>
            <h1 className="mt-3 text-4xl font-bold leading-[1.3] text-ink sm:text-5xl sm:leading-[1.25]">{t.title}</h1>
            <p className="mt-5 text-lg leading-8 text-ink-2">{t.intro}</p>
            <p className="mt-5 text-sm text-ink-3">{t.updated}</p>
          </div>
        </Container>
      </header>

      <Container className="grid gap-12 py-14 sm:py-16 lg:grid-cols-[220px_minmax(0,720px)] lg:gap-16">
        <nav aria-labelledby="toc-title" className="lg:sticky lg:top-24 lg:self-start">
          <h2 id="toc-title" className="text-sm font-semibold text-ink">{t.toc}</h2>
          <ol className="mt-3 space-y-1 border-s border-separator">
            {SECTIONS.map((key) => (
              <li key={key}>
                <a
                  href={`#${key}`}
                  className="-ms-px block border-s-2 border-transparent py-1.5 ps-4 text-[15px] leading-6 text-ink-2 transition-colors hover:border-ink-3 hover:text-ink"
                >
                  {t.sections[key].title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="min-w-0">
          <div className="space-y-12">
            {SECTIONS.map((key) => (
              <section key={key} aria-labelledby={key}>
                <h2 id={key} className="text-2xl font-bold leading-10 text-ink">{t.sections[key].title}</h2>
                <p className="mt-3 text-[17px] leading-8 text-ink-2">{t.sections[key].body}</p>
              </section>
            ))}
          </div>

          <aside className="mt-14 flex flex-col gap-4 rounded-lg border border-separator bg-surface p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
            <div>
              <h2 className="text-lg font-bold text-ink">{t.contactTitle}</h2>
              <p className="mt-1 text-[15px] leading-7 text-ink-2">{t.contactBody}</p>
            </div>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-pill bg-brand px-5 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-pressed"
            >
              <Mail aria-hidden className="size-4" />
              <span className="ltr-nums">{CONTACT_EMAIL}</span>
            </a>
          </aside>
        </div>
      </Container>
    </SiteShell>
  )
}
