import { Store, Users } from "lucide-react"
import type { LandingMessages } from "@/lib/landing"
import { ButtonLink, Container, SectionHeading } from "./ui"

/** Where every "join" CTA lands. Without a beta link, it says how invitations work. */
export function Beta({ t, betaUrl }: { t: LandingMessages["beta"]; betaUrl: string | null }) {
  const groups = [
    { icon: Users, ...t.people },
    { icon: Store, ...t.owners },
  ]
  return (
    <section id="beta" aria-labelledby="beta-title" className="py-24 sm:py-28">
      <Container>
        <div className="rounded-xl border border-separator bg-surface p-8 sm:p-12">
          <SectionHeading id="beta-title" kicker={t.kicker} title={t.title} lead={t.body} />
          <div className="mt-10 grid gap-8 md:grid-cols-2">
            {groups.map(({ icon: Icon, title, body }) => (
              <div key={title} data-reveal className="flex gap-4">
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-sm bg-brand-soft text-brand-text">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <h3 className="text-lg font-semibold text-ink">{title}</h3>
                  <p className="mt-1 text-base leading-7 text-ink-2">{body}</p>
                </div>
              </div>
            ))}
          </div>
          <div data-reveal className="mt-10 border-t border-separator pt-8">
            {betaUrl ? (
              <ButtonLink href={betaUrl} external>
                {t.cta}
              </ButtonLink>
            ) : (
              <p className="text-base font-medium text-ink-2">{t.noLink}</p>
            )}
          </div>
        </div>
      </Container>
    </section>
  )
}
