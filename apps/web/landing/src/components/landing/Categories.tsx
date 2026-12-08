import type { LandingMessages } from "@/lib/landing"
import { CategoryGlyph, Container, SectionHeading, cx, type PlaceTypeKey } from "./ui"

const ORDER: PlaceTypeKey[] = ["PHARMACY", "CLINIC", "RESTAURANT", "CAFE", "BARBERSHOP", "GYM"]
/** The pilot's three types lead and take more room. */
const FEATURED = new Set<PlaceTypeKey>(["PHARMACY", "CLINIC", "RESTAURANT"])

export function Categories({ t }: { t: LandingMessages["categories"] }) {
  return (
    <section aria-labelledby="categories-title" className="border-t border-separator bg-surface py-24 sm:py-32">
      <Container>
        <SectionHeading id="categories-title" kicker={t.kicker} title={t.title} lead={t.subtitle} />
        <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {ORDER.map((type, i) => {
            const item = t.items[type]
            const featured = FEATURED.has(type)
            return (
              <li
                key={type}
                data-reveal
                style={{ "--reveal-delay": `${i * 60}ms` } as React.CSSProperties}
                className={cx(
                  "group flex rounded-lg bg-canvas p-6 transition-transform duration-300 hover:-translate-y-1",
                  featured ? "min-h-52 flex-col justify-between lg:col-span-2" : "items-center gap-4 lg:col-span-2 xl:col-span-2",
                )}
              >
                <CategoryGlyph type={type} size={featured ? "lg" : "md"} />
                <div className={featured ? "mt-8" : ""}>
                  <h3 className={cx("font-bold text-ink", featured ? "text-2xl" : "text-lg")}>{item.name}</h3>
                  <p className="mt-1 text-[15px] leading-7 text-ink-2">{item.line}</p>
                </div>
              </li>
            )
          })}
        </ul>
        <p data-reveal className="mt-8 text-sm text-ink-2">{t.pilot}</p>
      </Container>
    </section>
  )
}
