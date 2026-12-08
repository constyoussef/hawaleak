import { notFound } from "next/navigation"
import { About } from "@/components/landing/About"
import { AskAround } from "@/components/landing/AskAround"
import { Beta } from "@/components/landing/Beta"
import { Categories } from "@/components/landing/Categories"
import { Discovery } from "@/components/landing/Discovery"
import { FinalCta } from "@/components/landing/FinalCta"
import { ForBusiness } from "@/components/landing/ForBusiness"
import { Hero } from "@/components/landing/Hero"
import { HowItWorks } from "@/components/landing/HowItWorks"
import { LiveInsights } from "@/components/landing/LiveInsights"
import { Problem } from "@/components/landing/Problem"
import { RevealObserver } from "@/components/landing/RevealObserver"
import { SiteFooter } from "@/components/landing/SiteFooter"
import { SiteHeader } from "@/components/landing/SiteHeader"
import { BETA_URL, isLocale, landingMessages } from "@/lib/landing"

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const t = landingMessages(locale)
  const brand = locale === "ar" ? "حواليك" : "Hawaleak"
  // Every "join / discover" CTA lands on the beta section, which links out when a beta URL is set.
  const cta = "#beta"

  return (
    <>
      <div id="top" />
      <SiteHeader locale={locale} nav={t.nav} brand={brand} ctaHref={cta} />
      <main id="main">
        <Hero t={t.hero} places={t.mockPlaces} sample={t.sample} ctaHref={cta} />
        <Problem t={t.problem} locale={locale} />
        <Discovery t={t.discovery} places={t.mockPlaces} soon={t.soon} sample={t.sample} callLabel={t.hero.mock.callLabel} />
        <AskAround t={t.ask} soon={t.soon} sample={t.sample} />
        <LiveInsights t={t.insights} soon={t.soon} sample={t.sample} />
        <Categories t={t.categories} />
        <ForBusiness t={t.business} locale={locale} ctaHref={cta} sample={t.sample} placeName={t.mockPlaces[0].name} />
        <HowItWorks t={t.how} />
        <About t={t.about} />
        <Beta t={t.beta} betaUrl={BETA_URL} />
        <FinalCta t={t.final} ctaHref={cta} />
      </main>
      <SiteFooter t={t.footer} nav={t.nav} brand={brand} locale={locale} />
      <RevealObserver />
    </>
  )
}
