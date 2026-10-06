"use client"

import { useActionState, useEffect, useRef } from "react"
import { UserPlus } from "lucide-react"
import { useTranslations } from "next-intl"
import { UserRole } from "@hawaleak/types"
import { createStaff, type CreateStaffState } from "@/lib/actions/users"
import { STAFF_ROLES } from "@/lib/auth/roles"

const inputClass =
  "w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"

export function CreateStaffForm() {
  const t = useTranslations("admin.users.create")
  const tRoles = useTranslations("roles")
  const formRef = useRef<HTMLFormElement>(null)
  const [state, action, pending] = useActionState<CreateStaffState, FormData>(createStaff, {})

  useEffect(() => {
    if (state.ok) formRef.current?.reset()
  }, [state])

  return (
    <form ref={formRef} action={action} className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
      <div>
        <h3 className="font-bold text-base text-foreground">{t("title")}</h3>
        <p className="text-xs text-muted-foreground">{t("subtitle")}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <label className="block md:col-span-2">
          <span className="block text-sm font-medium text-foreground mb-1">{t("email")}</span>
          <input name="email" type="email" required dir="ltr" className={inputClass} />
        </label>
        <label className="block">
          <span className="block text-sm font-medium text-foreground mb-1">{t("password")}</span>
          <input name="password" type="password" required minLength={8} autoComplete="new-password" dir="ltr" className={inputClass} />
        </label>
        <label className="block">
          <span className="block text-sm font-medium text-foreground mb-1">{t("role")}</span>
          <select name="role" defaultValue={UserRole.DATA_ENTRY} className={inputClass}>
            {STAFF_ROLES.map((role) => (
              <option key={role} value={role}>
                {tRoles(role)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-50"
        >
          <UserPlus size={16} />
          {pending ? t("submitting") : t("submit")}
        </button>
        {state.ok && <p className="text-sm text-emerald-500">{t("created")}</p>}
        {state.error && (
          <p role="alert" className="text-sm text-destructive">
            {t(`errors.${state.error}`)}
          </p>
        )}
      </div>
    </form>
  )
}
