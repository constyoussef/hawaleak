"use client"

import Image from "next/image"
import { useActionState } from "react"
import { useTranslations } from "next-intl"
import { Button, Field, Input } from "@hawaleak/ui"
import { InlineAlert } from "@/components/ui/InlineAlert"
import { login, type LoginState } from "@/lib/actions/auth"

export default function LoginPage() {
  const t = useTranslations("auth")
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {})

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Image src="/logo.png" alt="" width={56} height={56} priority className="mx-auto rounded-[16px] shadow-raised" />
          <h1 className="mt-5 text-2xl font-bold text-ink">{t("title")}</h1>
          <p className="mt-1 text-[15px] text-ink-2">{t("subtitle")}</p>
        </div>

        <form action={action} className="space-y-5 rounded-lg border border-separator bg-surface p-6 shadow-raised sm:p-7">
          <Field label={t("email")}>
            <Input id="email" name="email" type="email" required autoComplete="username" ltr />
          </Field>
          <Field label={t("password")}>
            <Input id="password" name="password" type="password" required autoComplete="current-password" ltr />
          </Field>

          {state.error && <InlineAlert>{t(`errors.${state.error}`)}</InlineAlert>}

          <Button type="submit" size="lg" loading={pending} className="w-full">
            {pending ? t("submitting") : t("submit")}
          </Button>
        </form>
      </div>
    </main>
  )
}
