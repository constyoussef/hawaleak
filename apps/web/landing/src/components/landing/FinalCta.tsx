import type { LandingMessages } from "@/lib/landing"
import { MiniMap } from "./AppMocks"
import { ButtonLink, Container } from "./ui"

export function FinalCta({ t, ctaHref }: { t: LandingMessages["final"]; ctaHref: string }) {
  return (
    <section aria-labelledby="final-title" className="pb-24 sm:pb-32">
      <Container>
        <div className="relative overflow-hidden rounded-xl bg-brand px-8 py-16 text-on-brand sm:px-14 sm:py-20">
          <MiniMap className="absolute inset-y-0 end-0 hidden w-[42%] opacity-25 mix-blend-luminosity lg:block" />
          <div className="relative max-w-2xl">
            <h2 id="final-title" data-reveal className="text-balance text-3xl font-bold leading-[1.4] sm:text-[42px] sm:leading-[1.35]">
              {t.title} <span className="text-on-brand/80">{t.titleAccent}</span>
            </h2>
            <p data-reveal className="mt-5 text-lg leading-8 text-on-brand/85">{t.body}</p>
            <div data-reveal className="mt-9">
              <ButtonLink href={ctaHref} variant="inverse">
                {t.cta}
              </ButtonLink>
            </div>
          </div>
        </div>
      </Container>
    </section>
  )
}
