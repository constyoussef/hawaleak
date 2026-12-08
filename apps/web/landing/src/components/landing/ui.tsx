import type { ComponentType, ReactNode, SVGProps } from "react"
import { Coffee, Dumbbell, Pill, Scissors, Stethoscope, UtensilsCrossed } from "lucide-react"

export type PlaceTypeKey = "PHARMACY" | "CLINIC" | "RESTAURANT" | "CAFE" | "BARBERSHOP" | "GYM"
export type StatusTone = "open" | "closingSoon" | "closed"

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ")
export { cx }

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mx-auto w-full max-w-grid px-5 sm:px-8", className)}>{children}</div>
}

/** Kicker, title and optional lead for a section; `id` goes on the title for aria-labelledby. */
export function SectionHeading({
  id,
  kicker,
  title,
  lead,
  soon,
  align = "start",
  tone = "default",
}: {
  id: string
  kicker: string
  title: string
  lead?: string
  soon?: string
  align?: "start" | "center"
  tone?: "default" | "inverse"
}) {
  const inverse = tone === "inverse"
  return (
    <div data-reveal className={cx("max-w-reading", align === "center" && "mx-auto text-center")}>
      <p
        className={cx(
          "flex items-center gap-3 text-sm font-semibold",
          align === "center" && "justify-center",
          inverse ? "text-canvas/70" : "text-brand-text",
        )}
      >
        {kicker}
        {soon ? <SoonBadge label={soon} inverse={inverse} /> : null}
      </p>
      <h2
        id={id}
        className={cx(
          "mt-3 text-balance text-3xl font-bold leading-[1.35] sm:text-4xl sm:leading-[1.3]",
          inverse ? "text-canvas" : "text-ink",
        )}
      >
        {title}
      </h2>
      {lead ? (
        <p className={cx("mt-4 text-lg leading-8", inverse ? "text-canvas/75" : "text-ink-2")}>{lead}</p>
      ) : null}
    </div>
  )
}

export function SoonBadge({ label, inverse = false }: { label: string; inverse?: boolean }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-pill border px-2.5 py-0.5 text-xs font-semibold",
        inverse ? "border-canvas/25 text-canvas/80" : "border-closing-soon/30 bg-closing-soon-soft text-closing-soon",
      )}
    >
      {label}
    </span>
  )
}

const PILL: Record<StatusTone, string> = {
  open: "bg-open-soft text-open",
  closingSoon: "bg-closing-soon-soft text-closing-soon",
  closed: "bg-surface-2 text-closed",
}

/** Same signal as the app: dot (hollow when closed) plus "until when". */
export function StatusPill({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill px-2.5 py-1 text-xs font-medium", PILL[tone])}>
      <span
        aria-hidden
        className={cx(
          "size-2 rounded-full",
          tone === "closed" ? "border-[1.5px] border-current" : "bg-current",
        )}
      />
      {children}
    </span>
  )
}

type Icon = ComponentType<SVGProps<SVGSVGElement> & { strokeWidth?: number }>

/** The app's category accents (tokens colorKey) and icons. */
export const CATEGORY: Record<PlaceTypeKey, { icon: Icon; fg: string; bg: string }> = {
  PHARMACY: { icon: Pill, fg: "text-cat-teal", bg: "bg-cat-teal-soft" },
  CLINIC: { icon: Stethoscope, fg: "text-cat-indigo", bg: "bg-cat-indigo-soft" },
  RESTAURANT: { icon: UtensilsCrossed, fg: "text-cat-orange", bg: "bg-cat-orange-soft" },
  CAFE: { icon: Coffee, fg: "text-cat-brown", bg: "bg-cat-brown-soft" },
  BARBERSHOP: { icon: Scissors, fg: "text-cat-violet", bg: "bg-cat-violet-soft" },
  GYM: { icon: Dumbbell, fg: "text-cat-olive", bg: "bg-cat-olive-soft" },
}

export function CategoryGlyph({ type, size = "md" }: { type: PlaceTypeKey; size?: "sm" | "md" | "lg" }) {
  const c = CATEGORY[type]
  const Glyph = c.icon
  const box = size === "sm" ? "size-9 rounded-sm" : size === "lg" ? "size-14 rounded-md" : "size-11 rounded-sm"
  const icon = size === "sm" ? "size-[18px]" : size === "lg" ? "size-7" : "size-5"
  return (
    <span aria-hidden className={cx("inline-flex shrink-0 items-center justify-center", box, c.bg, c.fg)}>
      <Glyph className={icon} strokeWidth={2} />
    </span>
  )
}

/** A phone outline around an app mock. Decorative: the mock carries its own text. */
export function PhoneFrame({ children, className, label }: { children: ReactNode; className?: string; label: string }) {
  return (
    <figure
      aria-label={label}
      className={cx(
        "relative w-[290px] rounded-[44px] border border-separator bg-surface p-2.5 shadow-overlay sm:w-[310px]",
        className,
      )}
    >
      <div className="relative overflow-hidden rounded-[36px] bg-canvas">
        <div aria-hidden className="absolute inset-x-0 top-2 z-10 mx-auto h-6 w-24 rounded-pill bg-[rgb(12_10_9)]" />
        {children}
      </div>
    </figure>
  )
}

const BUTTON = {
  primary: "bg-brand text-on-brand hover:bg-brand-pressed shadow-raised",
  secondary: "bg-surface text-ink border border-separator hover:bg-surface-2",
  inverse: "bg-canvas text-ink hover:bg-surface-2",
} as const

export function ButtonLink({
  href,
  children,
  variant = "primary",
  className,
  external,
}: {
  href: string
  children: ReactNode
  variant?: keyof typeof BUTTON
  className?: string
  external?: boolean
}) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={cx(
        "inline-flex min-h-12 items-center justify-center gap-2 rounded-pill px-6 text-base font-semibold transition-[transform,background-color] duration-200 hover:-translate-y-0.5 active:translate-y-0",
        BUTTON[variant],
        className,
      )}
    >
      {children}
    </a>
  )
}
