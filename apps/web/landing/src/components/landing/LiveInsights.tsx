import { Clock3, ServerCog, ShieldCheck } from "lucide-react"
import type { LandingMessages } from "@/lib/landing"
import { Container, SectionHeading, cx } from "./ui"

const POINT_ICONS = [ShieldCheck, ServerCog, Clock3]

export function LiveInsights({ t, soon, sample }: { t: LandingMessages["insights"]; soon: string; sample: string }) {
  const levels = [
    { key: "low", label: t.levels.low, on: false },
    { key: "moderate", label: t.levels.moderate, on: true },
    { key: "high", label: t.levels.high, on: false },
  ]
  return (
    <section aria-labelledby="insights-title" className="py-24 sm:py-32">
      <Container className="grid items-center gap-14 lg:grid-cols-[1fr_1.1fr]">
        {/* Geofence illustration: a report counts only from inside the circle. */}
        <figure data-reveal aria-label={sample} className="relative mx-auto aspect-square w-full max-w-[420px] order-2">
          <div className="absolute inset-0 rounded-full border border-dashed border-ink-3/40" />
          <div className="absolute inset-[18%] rounded-full bg-open-soft" />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-[78%] rounded-lg border border-separator bg-surface p-5 shadow-overlay">
              <div className="flex gap-1.5" role="presentation">
                {levels.map((l) => (
                  <span
                    key={l.key}
                    className={cx(
                      "flex-1 rounded-pill py-2 text-center text-sm font-semibold",
                      l.on ? "bg-closing-soon-soft text-closing-soon" : "bg-surface-2 text-ink-3",
                    )}
                  >
                    {l.label}
                  </span>
                ))}
              </div>
              <p className="mt-4 flex items-center gap-2 text-sm text-ink-2">
                <Clock3 className="size-4" aria-hidden />
                {t.wait}
              </p>
            </div>
          </div>
          <span className="absolute end-[14%] top-[16%] size-4 rounded-full border-2 border-surface bg-info shadow-raised" />
          <span className="absolute bottom-[10%] start-[8%] size-3 rounded-full border-2 border-surface bg-closed/60" />
        </figure>

        <div>
          <SectionHeading id="insights-title" kicker={t.kicker} title={t.title} lead={t.body} soon={soon} />
          <ul className="mt-10 space-y-7">
            {t.points.map((p, i) => {
              const Icon = POINT_ICONS[i] ?? ShieldCheck
              return (
                <li key={p.title} data-reveal className="flex gap-4">
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-sm bg-surface-2 text-ink">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold text-ink">{p.title}</h3>
                    <p className="mt-1 text-base leading-7 text-ink-2">{p.body}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </Container>
    </section>
  )
}
