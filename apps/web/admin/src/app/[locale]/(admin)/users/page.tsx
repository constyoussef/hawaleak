import { Users } from "lucide-react"
import { getFormatter, getTranslations } from "next-intl/server"
import { UserRole, type PaginatedResponse, type User } from "@hawaleak/types"
import {
  Badge,
  EmptyState,
  PageHeader,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type BadgeProps,
} from "@hawaleak/ui"
import { apiFetch } from "@/lib/api"
import { CreateStaffForm } from "./CreateStaffForm"

const PAGE_SIZE = 20

const ROLE_TONE: Partial<Record<string, NonNullable<BadgeProps["tone"]>>> = {
  [UserRole.ADMIN]: "brand",
  [UserRole.DATA_ENTRY]: "info",
  [UserRole.PLACE_OWNER]: "success",
}

export default async function UsersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ page?: string }>
}) {
  const [{ locale }, query] = await Promise.all([params, searchParams])
  const page = Math.max(1, Number(query.page) || 1)
  const [t, tRoles, tCommon, format] = await Promise.all([
    getTranslations("admin.users"),
    getTranslations("roles"),
    getTranslations("common"),
    getFormatter(),
  ])
  const users = await apiFetch<PaginatedResponse<User>>(`/users?page=${page}&pageSize=${PAGE_SIZE}`)
  const totalPages = Math.max(1, Math.ceil(users.total / PAGE_SIZE))

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />

      <div className="space-y-8">
        <CreateStaffForm />

        <section aria-labelledby="users-list-title" className="space-y-4">
          <h2 id="users-list-title" className="text-lg font-bold text-ink">
            {t("listTitle", { total: users.total })}
          </h2>
          {users.data.length === 0 ? (
            <EmptyState icon={<Users />} title={t("empty")} />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{t("email")}</TableHead>
                    <TableHead>{t("role")}</TableHead>
                    <TableHead>{t("points")}</TableHead>
                    <TableHead>{t("joined")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.data.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell className="font-medium">
                        <span dir="ltr">{user.email}</span>
                      </TableCell>
                      <TableCell>
                        <Badge tone={ROLE_TONE[user.role] ?? "neutral"}>{tRoles(user.role)}</Badge>
                      </TableCell>
                      <TableCell className="text-ink-2 tabular-nums">{t("pointsValue", { count: user.loyaltyPoints })}</TableCell>
                      <TableCell className="whitespace-nowrap text-[13px] text-ink-2">
                        {format.dateTime(new Date(user.createdAt), { dateStyle: "medium" })}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pagination
                page={page}
                pageCount={totalPages}
                hrefFor={(p) => `/${locale}/users?page=${p}`}
                labels={{
                  nav: tCommon("pagination"),
                  previous: tCommon("previous"),
                  next: tCommon("next"),
                  status: (p, count) => tCommon("pageOf", { page: p, pageCount: count }),
                }}
              />
            </>
          )}
        </section>
      </div>
    </>
  )
}
