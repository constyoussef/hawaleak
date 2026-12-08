import { Hand, MapPinned, Navigation, Smartphone } from "lucide-react"
import type { LandingMessages } from "@/lib/landing"
import { Container, SectionHeading } from "./ui"

const ICONS = [Smartphone, MapPinned, Hand, Navigation]

/** Four steps on one connecting line (horizontal on desktop, vertical on phones). */
export function HowItWorks({ t }: { t: LandingMessages["how"] }) {
  return (
    <section id="how" aria-labelledby="how-title" className="py-24 sm:py-32">
      <Container>
        <SectionHeading id="how-title" kicker={t.kicker} title={t.title} align="center" />
        <ol className="relative mx-auto mt-16 grid max-w-4xl gap-10 md:grid-cols-4 md:gap-6">
          <span aria-hidden className="absolute inset-y-6 start-6 w-px bg-separator md:inset-x-[12.5%] md:inset-y-auto md:start-auto md:top-6 md:h-px md:w-auto" />
          {t.steps.map((step, i) => {
            const Icon = ICONS[i]
            return (
              <li
                key={step.title}
                data-reveal
                style={{ "--reveal-delay": `${i * 100}ms` } as React.CSSProperties}
                className="relative flex gap-5 md:flex-col md:items-center md:text-center"
              >
                <span className="relative z-10 inline-flex size-12 shrink-0 items-center justify-center rounded-full border border-separator bg-surface text-brand-text shadow-raised">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <span className="ltr-nums inline-block text-xs font-semibold text-ink-3">0{i + 1}</span>
                  <h3 className="mt-1 text-lg font-bold text-ink">{step.title}</h3>
                  <p className="mt-1 text-[15px] leading-7 text-ink-2">{step.body}</p>
                </div>
              </li>
            )
          })}
        </ol>
      </Container>
    </section>
  )
}
