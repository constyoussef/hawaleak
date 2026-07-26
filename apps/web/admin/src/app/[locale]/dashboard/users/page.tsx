
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000"

async function getUsers() {
  try {
    const res = await fetch(`${API_URL}/users`, { cache: "no-store" })
    if (!res.ok) return []
    return res.json()
  } catch {
    return []
  }
}

export default async function UsersPage() {
  const users = await getUsers()

  return (
    <div className="space-y-6 dir-rtl" dir="rtl">
      <div>
        <h2 className="text-xl font-bold text-foreground">إدارة المستخدمين</h2>
        <p className="text-sm text-muted-foreground">قائمة مستخدمي التطبيق وأدوارهم ونقاط الولاء</p>
      </div>

      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        {users.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">لا يوجد مستخدمون حالياً</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                <tr>
                  <th className="p-3.5 font-medium">البريد الإلكتروني</th>
                  <th className="p-3.5 font-medium">الدور (Role)</th>
                  <th className="p-3.5 font-medium">نقاط الولاء</th>
                  <th className="p-3.5 font-medium">تاريخ التسجيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {users.map((user: any) => (
                  <tr key={user.id} className="hover:bg-muted/30 transition-colors">
                    <td className="p-3.5 font-medium text-foreground">{user.email}</td>
                    <td className="p-3.5">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
                        {user.role}
                      </span>
                    </td>
                    <td className="p-3.5 font-semibold text-amber-500">{user.loyaltyPoints || 0} نقطة</td>
                    <td className="p-3.5 text-xs text-muted-foreground">
                      {new Date(user.createdAt).toLocaleDateString("ar-EG")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
