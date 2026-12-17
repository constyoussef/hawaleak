"use client"

import { useState } from "react"
import { Flag } from "lucide-react"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import type { AdminRiderView, AdminTaskDetail } from "@hawaleak/types"
import { Badge, Button, Card, CardContent, Field, Textarea, useToast } from "@hawaleak/ui"
import { useRouter } from "@/i18n/navigation"
import { assignTask, cancelTask, markTaskReturned, type DeliveryErrorCode, type DeliveryResult } from "@/lib/actions/delivery"
import { selectClass } from "../forms/fieldStyles"
import { InlineAlert } from "../ui/InlineAlert"
import { useConfirm } from "../ui/useConfirm"
import { TaskStatusBadge } from "./parts"

const CANCELLABLE = ["CREATED", "SEARCHING_RIDER", "UNASSIGNABLE", "ASSIGNED", "AT_PICKUP", "PICKED_UP", "AT_DROPOFF"]

/** One task: facts, actions (assign, cancel with reason, mark returned) and the full history. */
export function TaskDetail({ initial, riders }: { initial: AdminTaskDetail; riders: AdminRiderView[] }) {
  const t = useTranslations("delivery")
  const tStatus = useTranslations("delivery.status")
  const format = useFormatter()
  const locale = useLocale()
  const toast = useToast()
  const router = useRouter()
  const { confirm, dialog } = useConfirm()
  const [task, setTask] = useState(initial)
  const [riderId, setRiderId] = useState("")
  const [reason, setReason] = useState("")
  const [cancelOpen, setCancelOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<DeliveryErrorCode | null>(null)

  const dt = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "medium" })
  const place = locale === "ar" && task.pickup.nameAr ? task.pickup.nameAr : task.pickup.name

  const run = async (call: () => Promise<DeliveryResult<AdminTaskDetail>>, done: string) => {
    setBusy(true)
    setError(null)
    const res = await call()
    setBusy(false)
    if (!res.ok) return setError(res.code)
    setTask(res.data)
    setCancelOpen(false)
    setReason("")
    toast({ title: t(`done.${done}` as Parameters<typeof t>[0]), tone: "success" })
    router.refresh()
  }

  const assign = async () => {
    const r = riders.find((x) => x.id === riderId)
    if (!r) return
    const ok = await confirm({ title: t("assign.confirmTitle"), description: t("assign.confirm", { name: r.displayName }), confirmLabel: t("assign.button") })
    if (ok) await run(() => assignTask(task.id, r.id), "assigned")
  }
  const cancel = async () => {
    const ok = await confirm({
      title: t("cancel.confirmTitle"),
      description: t(task.status === "PICKED_UP" || task.status === "AT_DROPOFF" ? "cancel.confirmAfterPickup" : "cancel.confirm"),
      confirmLabel: t("cancel.button"),
      destructive: true,
    })
    if (ok) await run(() => cancelTask(task.id, reason), "cancelled")
  }
  const returned = async () => {
    const ok = await confirm({ title: t("returned.confirmTitle"), description: t("returned.confirm"), confirmLabel: t("returned.button") })
    if (ok) await run(() => markTaskReturned(task.id, ""), "returned")
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-wrap items-center gap-2">
            <TaskStatusBadge status={task.status} />
            <Badge tone="outline">{t(`source.${task.source}`)}</Badge>
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-ink-2">{t("detail.pickup")}</dt><dd className="font-medium text-ink">{place}</dd></div>
            <div><dt className="text-ink-2">{t("detail.dropoff")}</dt><dd className="font-medium text-ink">{task.dropoff.label}</dd></div>
            <div><dt className="text-ink-2">{t("detail.point")}</dt><dd className="tabular-nums text-ink" dir="ltr">{task.dropoff.lat}, {task.dropoff.lng}</dd></div>
            <div><dt className="text-ink-2">{t("detail.rider")}</dt><dd className="text-ink">{task.rider?.displayName ?? t("detail.noRider")}</dd></div>
            <div><dt className="text-ink-2">{t("detail.created")}</dt><dd className="text-ink">{dt(task.createdAt)}</dd></div>
            <div><dt className="text-ink-2">{t("detail.updated")}</dt><dd className="text-ink">{dt(task.updatedAt)}</dd></div>
            {task.failReason && <div><dt className="text-ink-2">{t("detail.failReason")}</dt><dd className="whitespace-pre-line text-ink">{task.failReason}</dd></div>}
            {task.cancelReason && <div><dt className="text-ink-2">{t("detail.cancelReason")}</dt><dd className="whitespace-pre-line text-ink">{task.cancelReason}</dd></div>}
          </dl>
        </CardContent>
      </Card>

      {(task.status === "SEARCHING_RIDER" || task.status === "FAILED" || CANCELLABLE.includes(task.status)) && (
        <Card>
          <CardContent className="space-y-4 pt-6">
            <h2 className="text-lg font-semibold text-ink">{t("actions")}</h2>
            {task.status === "SEARCHING_RIDER" && (
              <div className="space-y-2">
                <Field label={t("assign.label")} helper={riders.length === 0 ? t("assign.none") : t("assign.help")}>
                  <select className={selectClass} value={riderId} onChange={(e) => setRiderId(e.target.value)} disabled={riders.length === 0}>
                    <option value="">{t("assign.choose")}</option>
                    {riders.map((r) => <option key={r.id} value={r.id}>{r.displayName}</option>)}
                  </select>
                </Field>
                <Button onClick={assign} disabled={!riderId || busy} loading={busy}>{t("assign.button")}</Button>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {task.status === "FAILED" && <Button variant="secondary" onClick={returned} disabled={busy}>{t("returned.button")}</Button>}
              {CANCELLABLE.includes(task.status) && (
                <Button variant="destructive" onClick={() => setCancelOpen(!cancelOpen)} disabled={busy}>{t("cancel.button")}</Button>
              )}
            </div>
            {cancelOpen && (
              <div className="space-y-3 rounded-md border border-separator p-4">
                <Field label={t("cancel.reason")} helper={t("cancel.reasonRequired")} required>
                  <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} />
                </Field>
                <Button variant="destructive" onClick={cancel} loading={busy} disabled={reason.trim().length < 3}>{t("continue")}</Button>
              </div>
            )}
            {error && <InlineAlert>{t(`errors.${error}`)}</InlineAlert>}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-3 pt-6">
          <h2 className="text-lg font-semibold text-ink">{t("history.title")}</h2>
          <ol className="space-y-3">
            {task.history.map((h) => (
              <li key={h.id} className={h.flagged ? "rounded-md border border-warning/40 bg-warning-soft p-3" : "rounded-md border border-separator p-3"}>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium text-ink">{h.from ? `${tStatus(h.from)} → ` : ""}{tStatus(h.to)}</span>
                  <Badge tone="outline">{t(`history.actor.${h.actorKind}`)}</Badge>
                  {h.flagged && <Badge tone="warning"><Flag aria-hidden className="size-3" />{t("history.flagged")}</Badge>}
                </div>
                <p className="mt-1 text-xs text-ink-2">
                  {dt(h.at)}
                  {h.deviceAt ? ` · ${t("history.deviceAt", { time: dt(h.deviceAt) })}` : ""}
                </p>
                {h.flagged && <p className="mt-1 text-xs text-ink-2">{t("history.flaggedHelp")}</p>}
                {h.note && <p className="mt-1 whitespace-pre-line text-sm text-ink">{h.note}</p>}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
      {dialog}
    </div>
  )
}
