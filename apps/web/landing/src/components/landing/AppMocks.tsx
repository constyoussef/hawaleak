import { MapPin, Phone, Search } from 'lucide-react'
import type { LandingMessages } from '@/lib/landing'
import {
  CategoryGlyph,
  StatusPill,
  cx,
  type PlaceTypeKey,
  type StatusTone,
} from './ui'

export type MockPlace = LandingMessages['mockPlaces'][number]

/** One place row, as in the app: icon, name, status pill + distance, call. */
export function PlaceRowMock({
  place,
  callLabel,
  compact = false,
}: {
  place: MockPlace
  callLabel: string
  compact?: boolean
}) {
  const closed = place.status === 'closed'
  return (
    <div
      className={cx(
        'flex items-center gap-3 px-3.5',
        compact ? 'py-2.5' : 'py-3',
        closed && 'opacity-60',
      )}
    >
      <CategoryGlyph type={place.type as PlaceTypeKey} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold text-ink">
          {place.name}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <StatusPill tone={place.status as StatusTone}>
            {place.statusText}
          </StatusPill>
          {!compact ? (
            <span className="text-[11px] text-ink-2">{place.meta}</span>
          ) : null}
        </div>
      </div>
      <span
        aria-label={callLabel}
        role="img"
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink"
      >
        <Phone className="size-4" />
      </span>
    </div>
  )
}

/** Inset grouped list, like the app's ListSection. */
export function GroupedList({ children }: { children: React.ReactNode }) {
  return (
    <div className="divide-y divide-separator overflow-hidden rounded-md bg-surface">
      {children}
    </div>
  )
}

/** The app's home screen: area, "what do you need?", search, categories, open now. */
export function AppHomeMock({
  m,
  places,
}: {
  m: LandingMessages['hero']['mock']
  places: MockPlace[]
}) {
  const tiles: PlaceTypeKey[] = ['PHARMACY', 'RESTAURANT', 'CLINIC', 'CAFE']
  return (
    <div className="px-3.5 pb-5 pt-11">
      <p className="flex items-center gap-1 text-[11px] font-medium text-ink-2">
        <MapPin className="size-3.5 text-brand-text" aria-hidden />
        {m.greeting}
      </p>
      <p className="mt-1 text-[22px] font-bold text-ink">{m.ask}</p>
      <div className="mt-3 flex items-center gap-2 rounded-pill bg-surface px-3.5 py-2.5 shadow-raised">
        <Search className="size-4 text-ink-2" aria-hidden />
        <span className="text-[13px] text-ink-3">{m.search}</span>
      </div>
      <div className="mt-4 grid grid-cols-4 gap-2">
        {tiles.map((t) => (
          <div
            key={t}
            className="flex flex-col items-center gap-1.5 rounded-md bg-surface py-2.5"
          >
            <CategoryGlyph type={t} size="sm" />
          </div>
        ))}
      </div>
      <p className="mb-2 mt-5 text-[13px] font-semibold text-ink-2">
        {m.openNow}
      </p>
      <GroupedList>
        {places.slice(0, 3).map((p) => (
          <PlaceRowMock
            key={p.name}
            place={p}
            callLabel={m.callLabel}
            compact
          />
        ))}
      </GroupedList>
    </div>
  )
}

/** A small stylised map: street grid, category pins, the user's dot. Decorative. */
export function MiniMap({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cx('relative overflow-hidden bg-surface-2', className)}
    >
      <svg
        className="absolute inset-0 size-full text-separator"
        preserveAspectRatio="none"
        viewBox="0 0 200 120"
      >
        <g stroke="currentColor" strokeWidth="3" fill="none">
          <path d="M-10 30 L210 18" />
          <path d="M-10 84 L210 96" />
          <path d="M48 -10 L66 130" />
          <path d="M140 -10 L126 130" />
        </g>
        <g stroke="currentColor" strokeWidth="1.2" fill="none" opacity="0.8">
          <path d="M-10 58 L210 56" />
          <path d="M96 -10 L98 130" />
          <path d="M176 -10 L186 130" />
        </g>
      </svg>
      <Pin className="start-[22%] top-[30%] bg-cat-teal" />
      <Pin className="start-[58%] top-[22%] bg-cat-teal" />
      <Pin className="start-[74%] top-[62%] bg-cat-orange" />
      <Pin className="start-[34%] top-[68%] bg-closed opacity-70" />
      <span className="absolute start-[48%] top-[48%]">
        <span className="absolute -inset-1 rounded-full bg-info/40 animate-pin-pulse" />
        <span className="relative block size-3.5 rounded-full border-2 border-surface bg-info" />
      </span>
    </div>
  )
}

function Pin({ className }: { className: string }) {
  return (
    <span
      className={cx(
        'absolute size-3.5 rounded-full border-2 border-surface shadow-raised',
        className,
      )}
    />
  )
}
