"use client"

import { useActionState, useEffect, useRef } from "react"
import { UserPlus } from "lucide-react"
import { useTranslations } from "next-intl"
import { UserRole } from "@hawaleak/types"
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Field, Input, useToast } from "@hawaleak/ui"
import { createStaff, type CreateStaffState } from "@/lib/actions/users"
import { STAFF_ROLES } from "@/lib/auth/roles"
import { selectClass } from "@/components/forms/fieldStyles"
import { InlineAlert } from "@/components/ui/InlineAlert"

export function CreateStaffForm() {
  const t = useTranslations("admin.users.create")
  const tRoles = useTranslations("roles")
  const toast = useToast()
  const formRef = useRef<HTMLFormElement>(null)
  const [state, action, pending] = useActionState<CreateStaffState, FormData>(createStaff, {})

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset()
      toast({ title: t("created"), tone: "success" })
    }
    // Once per submission result; t and toast are stable enough not to matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t("title")}</CardTitle>
        <CardDescription>{t("subtitle")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form ref={formRef} action={action} className="space-y-4">
          <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-4">
            <Field label={t("email")} required className="md:col-span-2">
              <Input name="email" type="email" required autoComplete="off" ltr />
            </Field>
            <Field label={t("password")} required>
              <Input name="password" type="password" required minLength={8} autoComplete="new-password" ltr />
            </Field>
            <Field label={t("role")}>
              <select name="role" defaultValue={UserRole.DATA_ENTRY} className={selectClass}>
                {STAFF_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {tRoles(role)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {state.error && <InlineAlert>{t(`errors.${state.error}`)}</InlineAlert>}
          <Button type="submit" loading={pending}>
            {!pending && <UserPlus aria-hidden />}
            {pending ? t("submitting") : t("submit")}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
