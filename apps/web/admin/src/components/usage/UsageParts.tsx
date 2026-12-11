import type { UsageDayTotals, UsageKind, UsageTopPlace, UsageTopSearch } from "@hawaleak/types"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"

export interface UsageLabels {
  kinds: Record<UsageKind, string>
  day: string
  searches: string
  zeroResult: string
  phones: string
  place: string
  count: string
  term: string
  noRows: string
}

/** One row per day, one column per kind (a table: no chart library). Newest day first. */
export function DailyTable({ days, labels, formatDay, formatNumber }: { days: UsageDayTotals[]; labels: UsageLabels; formatDay: (day: string) => string; formatNumber: (n: number) => string }) {
  const kinds = Object.keys(labels.kinds) as UsageKind[]
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{labels.day}</TableHead>
          {kinds.map((k) => (
            <TableHead key={k}>{labels.kinds[k]}</TableHead>
          ))}
          <TableHead>{labels.searches}</TableHead>
          <TableHead>{labels.zeroResult}</TableHead>
          <TableHead>{labels.phones}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {[...days].reverse().map((d) => (
          <TableRow key={d.day}>
            <TableCell className="whitespace-nowrap font-medium">{formatDay(d.day)}</TableCell>
            {kinds.map((k) => (
              <TableCell key={k} className="tabular-nums">
                {d.counts[k]}
              </TableCell>
            ))}
            <TableCell className="tabular-nums">{d.searches}</TableCell>
            <TableCell className="tabular-nums">{d.zeroResultSearches}</TableCell>
            <TableCell className="tabular-nums">{d.uniqueInstalls === null ? "—" : formatNumber(d.uniqueInstalls)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** Most-used places for one kind; each name opens the place's admin page. */
export function TopPlacesTable({ rows, labels, locale }: { rows: UsageTopPlace[]; labels: UsageLabels; locale: string }) {
  if (rows.length === 0) return <p className="text-sm text-ink-3">{labels.noRows}</p>
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{labels.place}</TableHead>
          <TableHead>{labels.count}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((p) => (
          <TableRow key={p.placeId}>
            <TableCell>
              <Link href={`/entry/places/${p.placeId}`} className="font-semibold text-ink hover:text-brand-text hover:underline">
                {locale === "ar" ? (p.nameAr ?? p.name) : p.name}
              </Link>
            </TableCell>
            <TableCell className="tabular-nums">{p.count}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** Searched words with their counts. The words are what people typed, so they keep their own direction. */
export function SearchTermsTable({ rows, labels }: { rows: UsageTopSearch[]; labels: UsageLabels }) {
  if (rows.length === 0) return <p className="text-sm text-ink-3">{labels.noRows}</p>
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{labels.term}</TableHead>
          <TableHead>{labels.count}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((s) => (
          <TableRow key={s.words}>
            <TableCell dir="auto" className="font-medium">
              {s.words}
            </TableCell>
            <TableCell className="tabular-nums">{s.count}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
