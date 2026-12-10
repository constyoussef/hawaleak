"use client"

import { useTranslations } from "next-intl"
import type { ClaimReviewAuditEvent } from "@hawaleak/types"
import { useDateTime } from "./parts"

/** Audit events as a compact timeline, newest first; before/after fold away. */
export function ReviewHistory({ events }: { events: ClaimReviewAuditEvent[] }) {
  const t = useTranslations("reviews.history")
  const dateTime = useDateTime()
  if (events.length === 0) return <p className="text-sm text-ink-2">{t("empty")}</p>
  return (
    <ol className="space-y-3 border-s border-separator ps-4">
      {events.map((e) => (
        <li key={e.id} className="relative text-sm">
          <span aria-hidden className="absolute -start-[21px] top-1.5 size-2.5 rounded-full bg-brand" />
          <p className="font-medium text-ink">
            <span dir="ltr">{e.action}</span>
            <span className="ms-2 text-[13px] font-normal text-ink-2">
              {e.actorDomain} · {dateTime(e.at)}
            </span>
          </p>
          {e.reason && <p className="text-ink-2">{e.reason}</p>}
          {(e.before != null || e.after != null) && (
            <details className="mt-1 text-[13px] text-ink-2">
              <summary className="cursor-pointer select-none">{t("details")}</summary>
              <div dir="ltr" className="mt-1 grid gap-2 sm:grid-cols-2">
                <pre className="overflow-x-auto rounded-sm bg-surface-2 p-2 text-xs">{t("before")}: {JSON.stringify(e.before, null, 2)}</pre>
                <pre className="overflow-x-auto rounded-sm bg-surface-2 p-2 text-xs">{t("after")}: {JSON.stringify(e.after, null, 2)}</pre>
              </div>
            </details>
          )}
        </li>
      ))}
    </ol>
  )
}
