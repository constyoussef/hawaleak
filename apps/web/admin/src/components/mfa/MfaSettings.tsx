"use client"

import { useActionState, useState } from "react"
import { KeyRound, ShieldCheck } from "lucide-react"
import { useTranslations } from "next-intl"
import type { MfaStatus } from "@hawaleak/types"
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input } from "@hawaleak/ui"
import { InlineAlert } from "@/components/ui/InlineAlert"
import { BackupCodeList, MfaSetupPanel } from "@/components/mfa/MfaParts"
import { mfaSettings, type MfaOp, type MfaSettingsState } from "@/lib/actions/mfa"

const LOW_CODES = 2

function OpButton({ op, pending, ...props }: React.ComponentProps<typeof Button> & { op: MfaOp; pending: MfaOp | null }) {
  return <Button type="submit" name="op" value={op} loading={pending === op} disabled={pending !== null} {...props} />
}

function CodeField({ label }: { label: string }) {
  return (
    <Field label={label}>
      <Input name="code" required autoComplete="one-time-code" minLength={6} maxLength={20} ltr className="max-w-48" />
    </Field>
  )
}

/** The signed-in admin's two-step sign-in (P1.6). */
export function MfaSettings({ status, since }: { status: MfaStatus; since: string | null }) {
  const t = useTranslations("mfa")
  const [state, action, isPending] = useActionState<MfaSettingsState, FormData>(mfaSettings, {})
  const [op, setOp] = useState<MfaOp | null>(null)
  const pending = isPending ? op : null
  const track = (e: React.FormEvent<HTMLFormElement>) => {
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    setOp((submitter?.value as MfaOp) ?? null)
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-3">
          <CardTitle className="text-base">{t("title")}</CardTitle>
          <Badge tone={status.enabled ? "success" : "neutral"}>{status.enabled ? t("on") : t("off")}</Badge>
        </div>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* Shown once, right after they are made, whatever the status says now. */}
        {state.backupCodes && <BackupCodeList codes={state.backupCodes} />}

        {status.enabled ? (
          <>
            <ul className="space-y-1 text-sm text-ink-2">
              {since && <li>{t("since", { date: since })}</li>}
              <li className={status.backupCodesLeft <= LOW_CODES ? "font-medium text-danger" : undefined}>
                {t("codesLeft", { count: status.backupCodesLeft })}
              </li>
              {status.required && <li>{t("requiredNote")}</li>}
            </ul>
            <form action={action} onSubmit={track} className="space-y-4">
              <CodeField label={t("confirmLabel")} />
              <div className="flex flex-wrap gap-3">
                <OpButton op="codes" pending={pending} variant="secondary">
                  {pending !== "codes" && <KeyRound aria-hidden />}
                  {t("newCodes")}
                </OpButton>
                {!status.required && (
                  <OpButton op="disable" pending={pending} variant="destructive">
                    {t("turnOff")}
                  </OpButton>
                )}
              </div>
            </form>
          </>
        ) : state.setup && state.done !== "enabled" ? (
          <form action={action} onSubmit={track} className="space-y-4">
            <MfaSetupPanel setup={state.setup} />
            <CodeField label={t("firstCodeLabel")} />
            <OpButton op="enable" pending={pending}>
              {t("turnOn")}
            </OpButton>
          </form>
        ) : (
          <form action={action} onSubmit={track}>
            {status.required && <p className="mb-3 text-sm text-ink-2">{t("requiredNote")}</p>}
            {state.done === "disabled" && <p className="mb-3 text-sm text-ink-2">{t("turnedOff")}</p>}
            <OpButton op="setup" pending={pending}>
              {pending !== "setup" && <ShieldCheck aria-hidden />}
              {t("setUp")}
            </OpButton>
          </form>
        )}

        {state.error && <InlineAlert>{t(`errors.${state.error}`)}</InlineAlert>}
      </CardContent>
    </Card>
  )
}
