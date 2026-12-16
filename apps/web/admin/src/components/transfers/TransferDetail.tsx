"use client"

import { useState } from "react"
import { Check, X } from "lucide-react"
import { useTranslations } from "next-intl"
import type { PlatformTransferDetail } from "@hawaleak/types"
import { Badge, Button, Card, CardContent, Field, Textarea, useToast } from "@hawaleak/ui"
import { Link, useRouter } from "@/i18n/navigation"
import { cancelTransfer, decideTransfer, type TransferActionResult, type TransferErrorCode } from "@/lib/actions/transfers"
import { InlineAlert } from "../ui/InlineAlert"
import { useConfirm } from "../ui/useConfirm"
import { ReviewHistory } from "../reviews/ReviewHistory"
import { Age, useDateTime, useLocalName } from "../reviews/parts"
import { TransferStatusBadge } from "./parts"

type Panel = "complete" | "cancel" | null

/** The whole transfer page; holds the latest detail so every action shows the refreshed state. */
export function TransferDetail({ initial }: { initial: PlatformTransferDetail }) {
  const t = useTranslations("transfers")
  const name = useLocalName()
  const dateTime = useDateTime()
  const toast = useToast()
  const router = useRouter()
  const { confirm, dialog } = useConfirm()
  const [detail, setDetail] = useState(initial)
  const [panel, setPanel] = useState<Panel>(null)
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<TransferErrorCode | null>(null)

  const { status } = detail
  const canDecide = status === "DISPUTED"
  const canCancel = status === "REQUESTED" || status === "ACCEPTED"
  const reasonOk = reason.trim().length > 0

  const run = async (call: () => Promise<TransferActionResult>, done: string) => {
    setBusy(true)
    setError(null)
    const res = await call()
    setBusy(false)
    if (!res.ok) return setError(res.code)
    setDetail(res.detail)
    setPanel(null)
    setReason("")
    toast({ title: t(`done.${done}` as Parameters<typeof t>[0]), tone: "success" })
    router.refresh()
  }

  const submit = async () => {
    if (panel === "complete") {
      const ok = await confirm({
        title: t("decide.completeConfirmTitle"),
        description: t("decide.completeExplain", { business: name(detail.business) }) + " " + t(detail.previousOwnerStays ? "decide.staysNote" : "decide.leavesNote"),
        confirmLabel: t("decide.complete"),
      })
      if (ok) await run(() => decideTransfer(detail.id, "COMPLETE", reason), "completed")
    } else if (panel === "cancel" && canDecide) {
      const ok = await confirm({
        title: t("decide.cancelConfirmTitle"),
        description: t("decide.cancelExplain"),
        confirmLabel: t("decide.cancel"),
        destructive: true,
      })
      if (ok) await run(() => decideTransfer(detail.id, "CANCEL", reason), "cancelled")
    } else if (panel === "cancel") {
      const ok = await confirm({
        title: t("cancel.confirmTitle"),
        description: t("cancel.confirm"),
        confirmLabel: t("cancel.button"),
        destructive: true,
      })
      if (ok) await run(() => cancelTransfer(detail.id, reason), "cancelled")
    }
  }

  const open = (p: Panel) => {
    setError(null)
    setPanel(panel === p ? null : p)
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-center gap-2">
            <TransferStatusBadge status={status} />
            {detail.claimId && <Badge tone="outline">{t("fromClaim")}</Badge>}
          </div>
          {status === "DISPUTED" && <p className="text-sm text-ink-2">{t("disputedHint")}</p>}
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink-2">{t("detail.business")}</dt>
              <dd className="font-medium text-ink">{name(detail.business)}</dd>
            </div>
            <div>
              <dt className="text-ink-2">{t("detail.from")}</dt>
              <dd className="font-medium tabular-nums text-ink" dir="ltr">{detail.from?.phoneMasked ?? t("noOwner")}</dd>
            </div>
            <div>
              <dt className="text-ink-2">{t("detail.to")}</dt>
              <dd className="font-medium tabular-nums text-ink" dir="ltr">{detail.to.phoneMasked}</dd>
            </div>
            <div>
              <dt className="text-ink-2">{t("detail.previousOwner")}</dt>
              <dd className="text-ink">{t(detail.previousOwnerStays ? "stays" : "leaves")}</dd>
            </div>
            <div>
              <dt className="text-ink-2">{t("detail.created")}</dt>
              <dd className="text-ink">{dateTime(detail.createdAt)} (<Age iso={detail.createdAt} />)</dd>
            </div>
            <div>
              <dt className="text-ink-2">{t("detail.updated")}</dt>
              <dd className="text-ink">{dateTime(detail.updatedAt)}</dd>
            </div>
            {detail.acceptedAt && (
              <div>
                <dt className="text-ink-2">{t("detail.accepted")}</dt>
                <dd className="text-ink">{dateTime(detail.acceptedAt)}</dd>
              </div>
            )}
            {detail.completesAt && (
              <div>
                <dt className="text-ink-2">{t("detail.completes")}</dt>
                <dd className="text-ink">{dateTime(detail.completesAt)}</dd>
              </div>
            )}
            {detail.reason && (
              <div>
                <dt className="text-ink-2">{t("detail.reason")}</dt>
                <dd className="whitespace-pre-line text-ink">{detail.reason}</dd>
              </div>
            )}
            {detail.decidedBy && (
              <div>
                <dt className="text-ink-2">{t("detail.decidedBy")}</dt>
                <dd className="text-ink" dir="ltr">{detail.decidedBy.email ?? detail.decidedBy.id}</dd>
              </div>
            )}
            {detail.claim && (
              <div>
                <dt className="text-ink-2">{t("detail.claim")}</dt>
                <dd>
                  <Link href={`/reviews/${detail.claim.id}`} className="text-brand-text hover:underline">{t("detail.openClaim")}</Link>
                </dd>
              </div>
            )}
          </dl>
        </CardContent>
      </Card>

      {(canDecide || canCancel) && (
        <Card>
          <CardContent className="space-y-4 pt-6">
            <h2 className="text-lg font-semibold text-ink">{t(canDecide ? "decide.title" : "cancel.title")}</h2>
            <div className="flex flex-wrap gap-2">
              {canDecide && (
                <Button onClick={() => open("complete")} disabled={busy}>
                  <Check aria-hidden />
                  {t("decide.complete")}
                </Button>
              )}
              <Button variant="destructive" onClick={() => open("cancel")} disabled={busy}>
                <X aria-hidden />
                {t(canDecide ? "decide.cancel" : "cancel.button")}
              </Button>
            </div>
            {panel && (
              <div className="space-y-3 rounded-md border border-separator p-4">
                <p className="text-sm text-ink-2">
                  {panel === "complete"
                    ? t("decide.completeExplain", { business: name(detail.business) })
                    : t(canDecide ? "decide.cancelExplain" : "cancel.confirm")}
                </p>
                <Field label={t("reason")} helper={t("reasonRequired")} required>
                  <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} />
                </Field>
                <Button variant={panel === "cancel" ? "destructive" : "primary"} onClick={submit} loading={busy} disabled={!reasonOk}>
                  {t("continue")}
                </Button>
              </div>
            )}
            {error && <InlineAlert>{t(`errors.${error}`)}</InlineAlert>}
          </CardContent>
          {dialog}
        </Card>
      )}

      <Card>
        <CardContent className="space-y-3 pt-6">
          <h2 className="text-lg font-semibold text-ink">{t("history")}</h2>
          <ReviewHistory events={detail.history} />
        </CardContent>
      </Card>
    </div>
  )
}
