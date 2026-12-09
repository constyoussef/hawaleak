import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Compass } from "lucide-react"
import { Container, SoonBadge } from "@/components/landing/ui"
import { SiteShell } from "@/components/site/SiteShell"
import { isLocale, landingMessages } from "@/lib/landing"

// The web directory is built in M4. Until then this says so plainly and
// shows no places — nothing here pretends to be live data.

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const t = landingMessages(locale).explore
  return {
    title: t.metaTitle,
    description: t.body,
    alternates: { canonical: `/${locale}/explore`, languages: { ar: "/ar/explore", en: "/en/explore" } },
    robots: { index: false },
  }
}

export default async function ExplorePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const all = landingMessages(locale)
  const t = all.explore

  return (
    <SiteShell locale={locale} path="/explore">
      <Container className="py-20 sm:py-28">
        <div className="mx-auto max-w-reading text-center">
          <span aria-hidden className="mx-auto inline-flex size-14 items-center justify-center rounded-md bg-brand-soft text-brand-text">
            <Compass className="size-7" />
          </span>
          <p className="mt-6 flex justify-center">
            <SoonBadge label={all.soon} />
          </p>
          <h1 className="mt-4 text-balance text-3xl font-bold leading-[1.35] text-ink sm:text-4xl">{t.title}</h1>
          <p className="mt-4 text-lg leading-8 text-ink-2">{t.body}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <a
              href={`/${locale}#beta`}
              className="inline-flex min-h-12 items-center rounded-pill bg-brand px-6 font-semibold text-on-brand transition-colors hover:bg-brand-pressed"
            >
              {all.nav.cta}
            </a>
            <a
              href={`/${locale}`}
              className="inline-flex min-h-12 items-center rounded-pill border border-separator px-6 font-medium text-ink hover:bg-surface-2"
            >
              {t.home}
            </a>
          </div>
        </div>
      </Container>
    </SiteShell>
  )
}
