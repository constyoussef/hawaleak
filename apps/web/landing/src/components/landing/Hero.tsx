import { ArrowDown, Check } from "lucide-react"
import type { LandingMessages } from "@/lib/landing"
import { AppHomeMock, MiniMap } from "./AppMocks"
import { ButtonLink, Container, PhoneFrame } from "./ui"

export function Hero({ t, places, sample, ctaHref }: { t: LandingMessages["hero"]; places: LandingMessages["mockPlaces"]; sample: string; ctaHref: string }) {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      {/* Faint street grid: the page sits on a map, quietly. */}
      <svg aria-hidden className="pointer-events-none absolute inset-0 -z-10 size-full text-separator/70" preserveAspectRatio="xMidYMid slice" viewBox="0 0 1200 800">
        <g stroke="currentColor" fill="none" strokeWidth="1.5">
          <path d="M0 220 L1200 160" /><path d="M0 560 L1200 620" /><path d="M300 0 L360 800" /><path d="M860 0 L820 800" />
        </g>
      </svg>
      <Container className="grid items-center gap-14 pb-20 pt-10 sm:pt-16 lg:grid-cols-[1.1fr_1fr] lg:gap-10 lg:pb-28">
        <div>
          <p data-reveal className="inline-flex items-center gap-2 rounded-pill border border-separator bg-surface px-3 py-1.5 text-sm font-medium text-ink-2">
            <span className="relative flex size-2">
              <span className="absolute inset-0 rounded-full bg-open animate-pin-pulse" />
              <span className="relative size-2 rounded-full bg-open" />
            </span>
            {t.eyebrow}
          </p>
          <h1 id="hero-title" data-reveal className="mt-6 text-balance text-[44px] font-bold leading-[1.2] text-ink sm:text-6xl sm:leading-[1.15]">
            {t.title} <span className="text-brand-text">{t.titleAccent}</span>
          </h1>
          <p data-reveal className="mt-6 max-w-[34rem] text-lg leading-8 text-ink-2 sm:text-xl sm:leading-9">
            {t.subtitle}
          </p>
          <div data-reveal className="mt-9 flex flex-wrap items-center gap-3">
            <ButtonLink href={ctaHref}>{t.primary}</ButtonLink>
            <ButtonLink href="#how" variant="secondary">
              {t.secondary}
              <ArrowDown className="size-4" aria-hidden />
            </ButtonLink>
          </div>
          <ul data-reveal className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-2">
            {t.facts.map((f) => (
              <li key={f} className="flex items-center gap-1.5">
                <Check className="size-4 text-open" aria-hidden />
                {f}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mx-auto flex w-full max-w-[460px] justify-center lg:justify-end">
          <PhoneFrame label={sample} className="animate-float">
            <AppHomeMock m={t.mock} places={places} />
          </PhoneFrame>
          <div aria-hidden className="absolute -bottom-6 start-0 w-52 overflow-hidden rounded-lg border border-separator bg-surface shadow-overlay sm:-start-4 lg:-start-10">
            <MiniMap className="h-28" />
            <p className="px-3.5 py-2.5 text-[13px] font-semibold text-ink">{t.mock.mapCard}</p>
          </div>
          <p className="absolute -bottom-14 end-0 text-xs text-ink-3">{sample}</p>
        </div>
      </Container>
    </section>
  )
}
