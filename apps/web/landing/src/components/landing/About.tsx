import type { LandingMessages } from "@/lib/landing"
import { Container, SectionHeading } from "./ui"

export function About({ t }: { t: LandingMessages["about"] }) {
  return (
    <section id="about" aria-labelledby="about-title" className="border-t border-separator bg-surface py-24 sm:py-28">
      <Container className="grid gap-14 lg:grid-cols-[1.1fr_1fr]">
        <SectionHeading id="about-title" kicker={t.kicker} title={t.title} lead={t.body} />
        <dl className="divide-y divide-separator border-y border-separator">
          {t.principles.map((p) => (
            <div key={p.title} data-reveal className="py-6">
              <dt className="text-lg font-semibold text-ink">{p.title}</dt>
              <dd className="mt-1 text-base leading-7 text-ink-2">{p.body}</dd>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  )
}
