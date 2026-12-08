import { CalendarClock, ChevronLeft, ChevronRight, Image as ImageIcon, ListChecks, Phone, Power, Stethoscope } from "lucide-react"
import type { LandingMessages, Locale } from "@/lib/landing"
import { ButtonLink, Container, PhoneFrame, SectionHeading } from "./ui"

const ICONS = [Power, CalendarClock, Phone, ListChecks, Stethoscope]

/** Owner mode: the open/closed toggle leads, as in the app. */
export function ForBusiness({ t, locale, ctaHref, sample, placeName }: { t: LandingMessages["business"]; locale: Locale; ctaHref: string; sample: string; placeName: string }) {
  const Chevron = locale === "ar" ? ChevronLeft : ChevronRight
  return (
    <section id="business" aria-labelledby="business-title" className="bg-surface-2 py-24 sm:py-32">
      <Container className="grid items-center gap-16 lg:grid-cols-[1fr_1.15fr]">
        <div className="flex justify-center">
          <PhoneFrame label={sample}>
            <div className="space-y-4 px-3.5 pb-6 pt-11">
              <p className="text-[20px] font-bold text-ink">{placeName}</p>
              <div className="flex items-center gap-3 rounded-lg border border-open bg-open-soft p-4">
                <div className="flex-1">
                  <p className="text-[17px] font-semibold text-open">{t.toggleOn}</p>
                  <p className="text-xs text-ink-2">{t.toggleSub}</p>
                </div>
                <span className="flex h-8 w-14 items-center justify-end rounded-pill bg-open p-1" dir="ltr">
                  <span className="size-6 rounded-full bg-surface shadow-raised" />
                </span>
              </div>
              <div className="divide-y divide-separator overflow-hidden rounded-md bg-surface">
                {t.points.slice(1, 4).map((p, i) => {
                  const Icon = ICONS[i + 1]
                  return (
                    <div key={p.title} className="flex items-center gap-3 px-3.5 py-3">
                      <span className="inline-flex size-8 items-center justify-center rounded-sm bg-surface-2 text-ink-2">
                        {i === 1 ? <ImageIcon className="size-4" /> : <Icon className="size-4" />}
                      </span>
                      <span className="flex-1 text-[13px] font-medium text-ink">{p.title}</span>
                      <Chevron className="size-4 text-ink-3" aria-hidden />
                    </div>
                  )
                })}
              </div>
            </div>
          </PhoneFrame>
        </div>

        <div>
          <SectionHeading id="business-title" kicker={t.kicker} title={t.title} lead={t.body} />
          <ul className="mt-10 grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {t.points.map((p, i) => {
              const Icon = ICONS[i] ?? Power
              return (
                <li key={p.title} data-reveal className="flex gap-3">
                  <Icon className="mt-1 size-5 shrink-0 text-brand-text" aria-hidden />
                  <div>
                    <h3 className="font-semibold text-ink">{p.title}</h3>
                    <p className="mt-1 text-[15px] leading-7 text-ink-2">{p.body}</p>
                  </div>
                </li>
              )
            })}
          </ul>
          <p data-reveal className="mt-10 border-s-2 border-brand ps-4 text-base leading-7 text-ink-2">{t.how}</p>
          <div data-reveal className="mt-8">
            <ButtonLink href={ctaHref}>{t.cta}</ButtonLink>
          </div>
        </div>
      </Container>
    </section>
  )
}
