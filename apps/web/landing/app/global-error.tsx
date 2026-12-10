"use client"

import * as Sentry from "@sentry/nextjs"
import { useEffect } from "react"

/**
 * Last-resort boundary: the root layout itself failed, so no translations
 * or styles are available. Reports the error and offers a reload.
 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  return (
    <html lang="ar" dir="rtl">
      <body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "4rem 1rem" }}>
        <h1 style={{ fontSize: "1.25rem" }}>حصلت مشكلة · Something went wrong</h1>
        <button type="button" onClick={() => window.location.reload()} style={{ marginTop: "1rem", padding: "0.5rem 1rem" }}>
          حمّل الصفحة تاني · Reload
        </button>
      </body>
    </html>
  )
}
