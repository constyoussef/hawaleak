import { ArrowLeft, ArrowRight } from "lucide-react"
import type { LandingMessages, Locale } from "@/lib/landing"
import { Container, SectionHeading } from "./ui"

/** Everyday friction, told as the things people actually say. */
export function Problem({ t, locale }: { t: LandingMessages["problem"]; locale: Locale }) {
  const Arrow = locale === "ar" ? ArrowLeft : ArrowRight
  return (
    <section aria-labelledby="problem-title" className="border-t border-separator bg-surface py-24 sm:py-28">
      <Container>
        <SectionHeading id="problem-title" kicker={t.kicker} title={t.title} />
        <ol className="mt-14 grid gap-x-12 gap-y-10 md:grid-cols-2">
          {t.items.map((item, i) => (
            <li
              key={item.quote}
              data-reveal
              style={{ "--reveal-delay": `${i * 80}ms` } as React.CSSProperties}
              className="border-t border-separator pt-6"
            >
              <span className="ltr-nums text-sm font-semibold text-ink-3">0{i + 1}</span>
              <p className="mt-3 text-2xl font-semibold leading-10 text-ink">{item.quote}</p>
              <p className="mt-2 text-base leading-7 text-ink-2">{item.detail}</p>
            </li>
          ))}
        </ol>
        <p data-reveal className="mt-16 flex items-center gap-3 text-xl font-semibold text-brand-text">
          {t.resolve}
          <Arrow className="size-5" aria-hidden />
        </p>
      </Container>
    </section>
  )
}
