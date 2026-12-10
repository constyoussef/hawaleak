"use client"

import { useState, useTransition } from "react"
import { Inbox } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ClaimReviewKind, ClaimReviewRow } from "@hawaleak/types"
import { Button, EmptyState, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { loadMoreReviews } from "@/lib/actions/reviews"
import type { ReviewStatusFilter } from "@/lib/reviews"
import { InlineAlert } from "../ui/InlineAlert"
import {
  Age,
  BusinessStatusBadge,
  ChannelBadge,
  ClaimStatusBadge,
  PhoneCheckBadge,
  WarningBadges,
  useLocalName,
} from "./parts"

interface ReviewsTableProps {
  kind: ClaimReviewKind
  status: ReviewStatusFilter
  initialRows: ClaimReviewRow[]
  initialCursor: string | null
}

/** One queue, oldest first; "Load more" follows nextCursor. */
export function ReviewsTable({ kind, status, initialRows, initialCursor }: ReviewsTableProps) {
  const t = useTranslations("reviews")
  const name = useLocalName()
  const [rows, setRows] = useState(initialRows)
  const [cursor, setCursor] = useState(initialCursor)
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()

  if (rows.length === 0) return <EmptyState icon={<Inbox />} title={t(status === "open" ? "emptyOpen" : "emptyFiltered")} />

  const more = () => {
    if (!cursor) return
    setFailed(false)
    startTransition(async () => {
      const res = await loadMoreReviews(kind, status, cursor)
      if (!res.ok) return setFailed(true)
      setRows((prev) => [...prev, ...res.list.data.filter((r) => !prev.some((p) => p.id === r.id))])
      setCursor(res.list.nextCursor)
    })
  }

  return (
    <div className="space-y-4">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>{t("table.place")}</TableHead>
            <TableHead>{t("table.business")}</TableHead>
            <TableHead>{t("table.channel")}</TableHead>
            <TableHead>{t("table.claimant")}</TableHead>
            <TableHead>{t("table.age")}</TableHead>
            <TableHead>{t("table.phoneCheck")}</TableHead>
            <TableHead>{t("table.warnings")}</TableHead>
            <TableHead>{t("table.status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="font-medium">
                <Link href={`/reviews/${r.id}`} className="text-brand-text hover:underline">
                  {name(r.place)}
                </Link>
              </TableCell>
              <TableCell><BusinessStatusBadge status={r.business.status} /></TableCell>
              <TableCell><ChannelBadge channel={r.channel} /></TableCell>
              <TableCell><span dir="ltr" className="tabular-nums">{r.claimant.phoneMasked}</span></TableCell>
              <TableCell className="whitespace-nowrap"><Age iso={r.createdAt} /></TableCell>
              <TableCell><PhoneCheckBadge value={r.phoneCheck} /></TableCell>
              <TableCell><WarningBadges warnings={r.warnings} /></TableCell>
              <TableCell><ClaimStatusBadge status={r.status} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {failed && <InlineAlert>{t("loadMoreError")}</InlineAlert>}
      {cursor && (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={more} loading={pending}>
            {t("loadMore")}
          </Button>
        </div>
      )}
    </div>
  )
}
