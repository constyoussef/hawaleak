import { getFormatter, getTranslations } from "next-intl/server"
import type { PaginatedResponse, User } from "@hawaleak/types"
import { Link } from "@/i18n/navigation"
import { apiFetch } from "@/lib/api"
import { CreateStaffForm } from "./CreateStaffForm"

const PAGE_SIZE = 20

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  const page = Math.max(1, Number((await searchParams).page) || 1)
  const [t, tRoles, format] = await Promise.all([
    getTranslations("admin.users"),
    getTranslations("roles"),
    getFormatter(),
  ])
  const users = await apiFetch<PaginatedResponse<User>>(`/users?page=${page}&pageSize=${PAGE_SIZE}`)
  const totalPages = Math.max(1, Math.ceil(users.total / PAGE_SIZE))

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      <CreateStaffForm />

      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        {users.data.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">{t("empty")}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                <tr>
                  <th className="p-3.5 font-medium text-start">{t("email")}</th>
                  <th className="p-3.5 font-medium text-start">{t("role")}</th>
                  <th className="p-3.5 font-medium text-start">{t("points")}</th>
                  <th className="p-3.5 font-medium text-start">{t("joined")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {users.data.map((user) => (
                  <tr key={user.id} className="hover:bg-muted/30 transition-colors">
                    <td className="p-3.5 font-medium text-foreground" dir="ltr">{user.email}</td>
                    <td className="p-3.5">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
                        {tRoles(user.role)}
                      </span>
                    </td>
                    <td className="p-3.5 font-semibold text-amber-500">
                      {t("pointsValue", { count: user.loyaltyPoints })}
                    </td>
                    <td className="p-3.5 text-xs text-muted-foreground">
                      {format.dateTime(new Date(user.createdAt), { dateStyle: "medium" })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="p-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>{t("pageInfo", { page, totalPages, total: users.total })}</span>
            <div className="flex items-center gap-2">
              {page > 1 && (
                <Link href={{ pathname: "/users", query: { page: page - 1 } }} className="px-3 py-1.5 rounded-md border border-border bg-background hover:bg-accent">
                  {t("prev")}
                </Link>
              )}
              {page < totalPages && (
                <Link href={{ pathname: "/users", query: { page: page + 1 } }} className="px-3 py-1.5 rounded-md border border-border bg-background hover:bg-accent">
                  {t("next")}
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
