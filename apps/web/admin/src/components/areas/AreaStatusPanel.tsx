"use client"

import { useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import type { AreaCoverage, AreaStatus } from "@hawaleak/types"
import {
  Badge,
  Button,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  useToast,
} from "@hawaleak/ui"
import { useRouter } from "@/i18n/navigation"
import { updateArea } from "@/lib/actions/areas"
import { InlineAlert } from "../ui/InlineAlert"
import { useConfirm } from "../ui/useConfirm"

/** "12 (60%)": a count and its share of the category's places. */
function Share({ part, of }: { part: number; of: number }) {
  return (
    <span className="tabular-nums">
      {part}
      {of > 0 && <span className="ms-1 text-ink-2">({Math.round((part / of) * 100)}%)</span>}
    </span>
  )
}

export function AreaStatusBadge({ status }: { status: AreaStatus }) {
  const t = useTranslations("admin.areas")
  return <Badge tone={status === "LIVE" ? "success" : "warning"}>{t(`status.${status}`)}</Badge>
}

/**
 * Status (COLLECTING | LIVE) with the coverage that should decide it: per
 * category, how many places are verified and have hours and a phone.
 * Switching asks first, quoting those numbers.
 */
export function AreaStatusPanel({ coverage }: { coverage: AreaCoverage }) {
  const t = useTranslations("admin.areas.statusPanel")
  const locale = useLocale()
  const router = useRouter()
  const toast = useToast()
  const { confirm, dialog } = useConfirm()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null | false>(false)
  const { area, total } = coverage
  const live = area.status === "LIVE"
  const name = locale === "ar" ? area.nameAr : area.nameEn
  const label = (c: { nameAr: string; nameEn: string }) => (locale === "ar" ? c.nameAr : c.nameEn)
  const launched = area.launchedAt
    ? new Intl.DateTimeFormat(
        locale === "ar" ? "ar-EG-u-nu-latn-ca-gregory" : "en-GB-u-nu-latn",
        { dateStyle: "medium" },
      ).format(new Date(area.launchedAt))
    : null

  const toggle = async () => {
    const next: AreaStatus = live ? "COLLECTING" : "LIVE"
    const counts = t("counts", { ...total })
    const ok = await confirm({
      title: t(live ? "confirmHideTitle" : "confirmLiveTitle", { name }),
      description: live
        ? t("confirmHide", { count: total.places })
        : total.places === 0
          ? t("confirmLiveEmpty")
          : t("confirmLive", { counts }),
      confirmLabel: t(live ? "hide" : "goLive"),
      destructive: live,
    })
    if (!ok) return
    setPending(true)
    setError(false)
    const result = await updateArea(area.id, { status: next })
    setPending(false)
    if (!result.ok) {
      setError(result.message)
      return
    }
    toast({ title: t(live ? "hidden" : "wentLive", { name }), tone: "success" })
    router.refresh()
  }

  return (
    <Card>
      <CardContent className="space-y-5 pt-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
              {t("title")}
              <AreaStatusBadge status={area.status} />
            </h2>
            <p className="text-sm text-ink-2">
              {live ? t("liveHint") : t("collectingHint")}
              {launched && <> {t("launched", { date: launched })}</>}
            </p>
          </div>
          <Button variant={live ? "secondary" : "primary"} onClick={toggle} loading={pending}>
            {t(live ? "hide" : "goLive")}
          </Button>
        </div>

        {error !== false && <InlineAlert>{error ?? t("error")}</InlineAlert>}

        {coverage.categories.length === 0 ? (
          <p className="rounded-md bg-surface-2 px-4 py-3 text-sm text-ink-2">{t("noPlaces")}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{t("category")}</TableHead>
                <TableHead>{t("places")}</TableHead>
                <TableHead>{t("verified")}</TableHead>
                <TableHead>{t("withHours")}</TableHead>
                <TableHead>{t("withPhone")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {coverage.categories.map((c) => (
                <TableRow key={c.slug}>
                  <TableCell className="font-medium">{label(c)}</TableCell>
                  <TableCell className="tabular-nums">{c.places}</TableCell>
                  <TableCell><Share part={c.verified} of={c.places} /></TableCell>
                  <TableCell><Share part={c.withHours} of={c.places} /></TableCell>
                  <TableCell><Share part={c.withPhone} of={c.places} /></TableCell>
                </TableRow>
              ))}
              <TableRow className="font-semibold hover:bg-transparent">
                <TableCell>{t("total")}</TableCell>
                <TableCell className="tabular-nums">{total.places}</TableCell>
                <TableCell><Share part={total.verified} of={total.places} /></TableCell>
                <TableCell><Share part={total.withHours} of={total.places} /></TableCell>
                <TableCell><Share part={total.withPhone} of={total.places} /></TableCell>
              </TableRow>
            </TableBody>
          </Table>
        )}
      </CardContent>
      {dialog}
    </Card>
  )
}
