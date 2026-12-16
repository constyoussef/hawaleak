"use client"

import Image from "next/image"
import { useActionState } from "react"
import { useTranslations } from "next-intl"
import { Button, Field, Input } from "@hawaleak/ui"
import { InlineAlert } from "@/components/ui/InlineAlert"
import { BackupCodeList, MfaSetupPanel } from "@/components/mfa/MfaParts"
import { login, type LoginState } from "@/lib/actions/auth"

export default function LoginPage() {
  const t = useTranslations("auth")
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {})
  const step = state.step ?? "password"

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Image src="/logo.png" alt="" width={56} height={56} priority className="mx-auto rounded-[16px] shadow-raised" />
          <h1 className="mt-5 text-2xl font-bold text-ink">{step === "password" ? t("title") : t(`mfa.${step}.title`)}</h1>
          <p className="mt-1 text-[15px] text-ink-2">{step === "password" ? t("subtitle") : t(`mfa.${step}.subtitle`)}</p>
        </div>

        <form action={action} className="relative space-y-5 overflow-hidden rounded-lg border before:absolute before:inset-x-0 before:top-0 before:h-1 before:bg-[linear-gradient(90deg,var(--hk-accent-pink),var(--hk-accent-violet))] before:content-[''] border-separator bg-surface p-6 shadow-raised sm:p-7">
          <input type="hidden" name="step" value={step} />

          {step === "password" ? (
            <>
              <Field label={t("email")}>
                <Input id="email" name="email" type="email" required autoComplete="username" ltr />
              </Field>
              <Field label={t("password")}>
                <Input id="password" name="password" type="password" required autoComplete="current-password" ltr />
              </Field>
            </>
          ) : (
            <>
              {step === "enroll" && state.setup && <MfaSetupPanel setup={state.setup} />}
              {step === "backup" && state.backupCodes && <BackupCodeList codes={state.backupCodes} />}
              <Field label={t(`mfa.${step}.codeLabel`)} helper={step === "verify" ? t("mfa.verify.helper") : undefined}>
                {/* key: a new step starts with an empty box */}
                <Input
                  key={step}
                  id="code"
                  name="code"
                  required
                  autoFocus
                  autoComplete="one-time-code"
                  inputMode={step === "verify" ? "text" : "numeric"}
                  minLength={6}
                  maxLength={20}
                  ltr
                />
              </Field>
            </>
          )}

          {state.error && <InlineAlert>{t(`errors.${state.error}`)}</InlineAlert>}

          <Button type="submit" size="lg" loading={pending} className="w-full">
            {pending ? t("submitting") : step === "enroll" ? t("mfa.enroll.submit") : t("submit")}
          </Button>
          {step !== "password" && (
            <a href="" className="block text-center text-sm font-medium text-ink-2 underline-offset-4 hover:underline">
              {t("mfa.startOver")}
            </a>
          )}
        </form>
      </div>
    </main>
  )
}
