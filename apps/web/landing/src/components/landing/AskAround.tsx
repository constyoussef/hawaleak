import { Check, MapPin } from "lucide-react"
import type { LandingMessages } from "@/lib/landing"
import { Container, SectionHeading } from "./ui"

/** Inverted band: Ask around is the differentiator, so it gets its own look. */
export function AskAround({ t, soon, sample }: { t: LandingMessages["ask"]; soon: string; sample: string }) {
  return (
    <section aria-labelledby="ask-title" className="bg-ink py-24 text-canvas sm:py-32">
      <Container className="grid items-center gap-14 lg:grid-cols-2">
        <div>
          <SectionHeading id="ask-title" kicker={t.kicker} title={t.title} lead={t.body} soon={soon} tone="inverse" />
          <ul data-reveal className="mt-8 space-y-3">
            {t.rules.map((r) => (
              <li key={r} className="flex gap-3 text-base leading-7 text-canvas/80">
                <Check className="mt-1 size-4 shrink-0 text-canvas" aria-hidden />
                {r}
              </li>
            ))}
          </ul>
        </div>

        <figure data-reveal aria-label={sample} className="space-y-4">
          <div className="ms-auto max-w-sm rounded-xl rounded-ee-sm bg-brand px-5 py-4 text-on-brand shadow-overlay">
            <p className="text-lg font-semibold leading-8">{t.question}</p>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-on-brand/80">
              <MapPin className="size-3.5" aria-hidden />
              {sample}
            </p>
          </div>
          {t.replies.map((r, i) => (
            <div
              key={r.from}
              style={{ "--reveal-delay": `${150 + i * 120}ms` } as React.CSSProperties}
              className="max-w-sm rounded-xl rounded-es-sm border border-canvas/15 bg-canvas/[0.06] px-5 py-4"
            >
              <p className="text-xs font-medium text-canvas/60">{r.from}</p>
              <p className="mt-1 text-base leading-7 text-canvas">{r.text}</p>
            </div>
          ))}
        </figure>
      </Container>
    </section>
  )
}
