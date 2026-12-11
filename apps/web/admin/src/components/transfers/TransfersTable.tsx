"use client"

import { useState, useTransition } from "react"
import { Inbox } from "lucide-react"
import { useTranslations } from "next-intl"
import type { PlatformTransferRow } from "@hawaleak/types"
import { Badge, Button, EmptyState, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { loadMoreTransfers } from "@/lib/actions/transfers"
import type { TransferStatusFilter } from "@/lib/transfers"
import { InlineAlert } from "../ui/InlineAlert"
import { Age, useDateTime, useLocalName } from "../reviews/parts"
import { TransferStatusBadge } from "./parts"

interface Props {
  status: TransferStatusFilter
  initialRows: PlatformTransferRow[]
  initialCursor: string | null
}

/** One queue, oldest first; "Load more" follows nextCursor. */
export function TransfersTable({ status, initialRows, initialCursor }: Props) {
  const t = useTranslations("transfers")
  const name = useLocalName()
  const dateTime = useDateTime()
  const [rows, setRows] = useState(initialRows)
  const [cursor, setCursor] = useState(initialCursor)
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()

  if (rows.length === 0) return <EmptyState icon={<Inbox />} title={t(status === "open" ? "emptyOpen" : "emptyFiltered")} />

  const more = () => {
    if (!cursor) return
    setFailed(false)
    startTransition(async () => {
      const res = await loadMoreTransfers(status, cursor)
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
            <TableHead>{t("table.business")}</TableHead>
            <TableHead>{t("table.parties")}</TableHead>
            <TableHead>{t("table.status")}</TableHead>
            <TableHead>{t("table.previousOwner")}</TableHead>
            <TableHead>{t("table.created")}</TableHead>
            <TableHead>{t("table.completes")}</TableHead>
            <TableHead>{t("table.source")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="font-medium">
                <Link href={`/transfers/${r.id}`} className="text-brand-text hover:underline">
                  {name(r.business)}
                </Link>
              </TableCell>
              <TableCell>
                <span dir="ltr" className="whitespace-nowrap tabular-nums">
                  {r.from?.phoneMasked ?? t("noOwner")} → {r.to.phoneMasked}
                </span>
              </TableCell>
              <TableCell><TransferStatusBadge status={r.status} /></TableCell>
              <TableCell>{t(r.previousOwnerStays ? "stays" : "leaves")}</TableCell>
              <TableCell className="whitespace-nowrap"><Age iso={r.createdAt} /></TableCell>
              <TableCell className="whitespace-nowrap">
                {r.status === "ACCEPTED" && r.completesAt ? t("completesOn", { date: dateTime(r.completesAt) }) : <span className="text-ink-3">—</span>}
              </TableCell>
              <TableCell>{r.claimId ? <Badge tone="outline">{t("fromClaim")}</Badge> : <span className="text-ink-3">—</span>}</TableCell>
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
