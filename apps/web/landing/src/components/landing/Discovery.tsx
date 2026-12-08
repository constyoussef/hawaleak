import { MapPin, MessageCircle, Navigation, Phone, Search } from "lucide-react"
import type { LandingMessages } from "@/lib/landing"
import { GroupedList, PlaceRowMock } from "./AppMocks"
import { CategoryGlyph, Container, SectionHeading, SoonBadge, StatusPill, cx } from "./ui"

type T = LandingMessages["discovery"]

/** The five steps, each next to the piece of app UI it describes. */
export function Discovery({ t, places, soon, sample, callLabel }: { t: T; places: LandingMessages["mockPlaces"]; soon: string; sample: string; callLabel: string }) {
  const s = t.screens
  const screens = [
    <SearchScreen key="search" label={s.search} />,
    <GroupedList key="results">
      {places.map((p) => (
        <PlaceRowMock key={p.name} place={p} callLabel={callLabel} />
      ))}
    </GroupedList>,
    <ProfileScreen key="profile" s={s} place={places[0]} />,
    <CompareScreen key="compare" s={s} />,
    <ContactScreen key="contact" s={s} />,
  ]

  return (
    <section id="discover" aria-labelledby="discover-title" className="py-24 sm:py-32">
      <Container>
        <SectionHeading id="discover-title" kicker={t.kicker} title={t.title} lead={t.subtitle} />
        <ol className="mt-14 divide-y divide-separator border-y border-separator">
          {t.steps.map((step, i) => (
            <li
              key={step.title}
              data-reveal
              className="grid items-center gap-8 py-12 md:grid-cols-[1fr_1.1fr] md:gap-16"
            >
              <div className={cx(i % 2 === 1 && "md:order-2")}>
                <div className="flex items-center gap-3">
                  <span className="ltr-nums inline-flex size-9 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand-text">
                    {i + 1}
                  </span>
                  {"soon" in step && step.soon ? <SoonBadge label={soon} /> : null}
                </div>
                <h3 className="mt-4 text-2xl font-bold text-ink">{step.title}</h3>
                <p className="mt-2 max-w-md text-base leading-7 text-ink-2">{step.body}</p>
              </div>
              <div aria-label={sample} role="img" className="rounded-lg bg-surface-2 p-4 sm:p-6">
                {screens[i]}
              </div>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  )
}

function SearchScreen({ label }: { label: string }) {
  const types = ["PHARMACY", "CLINIC", "RESTAURANT", "CAFE", "BARBERSHOP", "GYM"] as const
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 rounded-pill bg-surface px-4 py-3 shadow-raised">
        <Search className="size-4 text-ink-2" aria-hidden />
        <span className="text-sm text-ink-3">{label}</span>
      </div>
      <div className="grid grid-cols-6 gap-2">
        {types.map((ty) => (
          <div key={ty} className="flex justify-center rounded-md bg-surface py-3">
            <CategoryGlyph type={ty} size="sm" />
          </div>
        ))}
      </div>
    </div>
  )
}

function ProfileScreen({ s, place }: { s: T["screens"]; place: LandingMessages["mockPlaces"][number] }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <CategoryGlyph type="PHARMACY" size="lg" />
        <div>
          <p className="text-lg font-bold text-ink">{place.name}</p>
          <StatusPill tone="open">{place.statusText}</StatusPill>
        </div>
      </div>
      <GroupedList>
        <Row label={s.profileHours} value={s.profileHoursValue} />
        <Row label={s.profileAddress} value={s.profileAddressValue} icon={<MapPin className="size-4" />} />
      </GroupedList>
      <p className="text-xs text-ink-3">{s.updated}</p>
    </div>
  )
}

function Row({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
      <span className="flex items-center gap-2 text-ink-2">
        {icon}
        {label}
      </span>
      <span className="font-medium text-ink">{value}</span>
    </div>
  )
}

function CompareScreen({ s }: { s: T["screens"] }) {
  const rows = [
    { label: s.compareRow1, a: true, b: false },
    { label: s.compareRow2, a: true, b: true },
  ]
  return (
    <div className="overflow-hidden rounded-md bg-surface text-sm">
      <div className="grid grid-cols-3 border-b border-separator px-4 py-3 font-semibold text-ink">
        <span />
        <span>{s.compareA}</span>
        <span>{s.compareB}</span>
      </div>
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-3 border-b border-separator px-4 py-3 last:border-b-0">
          <span className="text-ink-2">{r.label}</span>
          <span className={r.a ? "font-medium text-open" : "text-closed"}>{r.a ? s.yes : s.no}</span>
          <span className={r.b ? "font-medium text-open" : "text-closed"}>{r.b ? s.yes : s.no}</span>
        </div>
      ))}
    </div>
  )
}

function ContactScreen({ s }: { s: T["screens"] }) {
  const actions = [
    { icon: Phone, label: s.call, primary: true },
    { icon: MessageCircle, label: s.whatsapp },
    { icon: Navigation, label: s.directions },
  ]
  return (
    <div className="grid grid-cols-3 gap-2 rounded-md bg-surface p-3 shadow-raised">
      {actions.map(({ icon: Icon, label, primary }) => (
        <span
          key={label}
          className={cx(
            "flex min-h-12 items-center justify-center gap-1.5 rounded-pill text-sm font-semibold",
            primary ? "bg-brand text-on-brand" : "bg-surface-2 text-ink",
          )}
        >
          <Icon className="size-4" aria-hidden />
          {label}
        </span>
      ))}
    </div>
  )
}
