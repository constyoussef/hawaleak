"use client"

import { useActionState } from "react"
import { useTranslations } from "next-intl"
import { login, type LoginState } from "@/lib/actions/auth"

const inputClass =
  "w-full px-3.5 py-2.5 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"

export default function LoginPage() {
  const t = useTranslations("auth")
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {})

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-card border border-border rounded-2xl p-8 shadow-xl space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-primary text-primary-foreground font-bold text-2xl mx-auto flex items-center justify-center shadow-md">
            H
          </div>
          <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>

        <form action={action} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-foreground mb-1">
              {t("email")}
            </label>
            <input id="email" name="email" type="email" required autoComplete="username" dir="ltr" className={inputClass} />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-foreground mb-1">
              {t("password")}
            </label>
            <input id="password" name="password" type="password" required autoComplete="current-password" dir="ltr" className={inputClass} />
          </div>

          {state.error && (
            <p role="alert" className="text-sm text-destructive">
              {t(`errors.${state.error}`)}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="w-full py-3 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity shadow-md disabled:opacity-50"
          >
            {pending ? t("submitting") : t("submit")}
          </button>
        </form>
      </div>
    </div>
  )
}
