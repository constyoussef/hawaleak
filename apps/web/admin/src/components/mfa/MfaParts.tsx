"use client"

import { useState } from "react"
import { Check, Copy } from "lucide-react"
import { useTranslations } from "next-intl"
import { Button } from "@hawaleak/ui"
import type { MfaSetupView } from "@/lib/auth/mfa"

/** The QR code to scan, and the key for typing in by hand. */
export function MfaSetupPanel({ setup }: { setup: MfaSetupView }) {
  const t = useTranslations("mfa")
  return (
    <div className="space-y-3">
      <ol className="list-decimal space-y-1 ps-5 text-sm text-ink-2">
        <li>{t("scanStep")}</li>
        <li>{t("codeStep")}</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element -- a data URL made on the server */}
      <img src={setup.qr} alt={t("qrAlt")} width={184} height={184} className="mx-auto rounded-md border border-separator bg-white p-2" />
      <p className="text-center text-xs text-ink-2">
        {t("manualKey")}{" "}
        <code dir="ltr" className="select-all break-all font-mono text-[13px] text-ink">
          {setup.secret.replace(/(.{4})/g, "$1 ").trim()}
        </code>
      </p>
    </div>
  )
}

/** Backup codes, shown once, with a copy button. */
export function BackupCodeList({ codes }: { codes: string[] }) {
  const t = useTranslations("mfa")
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(codes.join("\n"))
    setCopied(true)
  }
  return (
    <div className="space-y-3 rounded-md border border-separator bg-canvas p-4">
      <p className="text-sm font-medium text-ink">{t("backupIntro")}</p>
      <ul dir="ltr" className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono text-[15px] text-ink">
        {codes.map((c) => (
          <li key={c} className="select-all">
            {c}
          </li>
        ))}
      </ul>
      <Button type="button" variant="secondary" size="sm" onClick={copy}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        {copied ? t("copied") : t("copy")}
      </Button>
    </div>
  )
}
