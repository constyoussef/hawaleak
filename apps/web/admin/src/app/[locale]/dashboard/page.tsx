import Link from 'next/link'
import { PlaceStatusBadge } from '@/components/places/PlaceStatusBadge'
import { PlaceTypeBadge } from '@/components/places/PlaceTypeBadge'
import { MapPin, CheckCircle2, Clock, AlertTriangle } from 'lucide-react'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'

async function getDashboardData() {
  try {
    const [statsRes, placesRes] = await Promise.all([
      fetch(`${API_URL}/places/stats`, { cache: 'no-store' }),
      fetch(`${API_URL}/places?pageSize=10`, { cache: 'no-store' }),
    ])

    const stats = statsRes.ok
      ? await statsRes.json()
      : { total: 0, complete: 0, inProgress: 0, needsReview: 0 }

    const placesData = placesRes.ok
      ? await placesRes.json()
      : { items: [], total: 0 }

    return { stats, recentPlaces: placesData.items || [] }
  } catch {
    return {
      stats: { total: 0, complete: 0, inProgress: 0, needsReview: 0 },
      recentPlaces: [],
    }
  }
}

export default async function DashboardOverviewPage() {
  const { stats, recentPlaces } = await getDashboardData()

  return (
    <div className="space-y-6 dir-rtl" dir="rtl">
      {/* 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Places */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              إجمالي الأماكن
            </p>
            <h3 className="text-3xl font-bold text-foreground mt-1">
              {stats.total}
            </h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <MapPin size={24} />
          </div>
        </div>

        {/* Complete */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              مكتملة الإدخال
            </p>
            <h3 className="text-3xl font-bold text-emerald-500 mt-1">
              {stats.complete}
            </h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
            <CheckCircle2 size={24} />
          </div>
        </div>

        {/* In Progress */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              قيد العمل
            </p>
            <h3 className="text-3xl font-bold text-amber-500 mt-1">
              {stats.inProgress}
            </h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <Clock size={24} />
          </div>
        </div>

        {/* Needs Review */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              تحتاج مراجعة
            </p>
            <h3 className="text-3xl font-bold text-rose-500 mt-1">
              {stats.needsReview}
            </h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center">
            <AlertTriangle size={24} />
          </div>
        </div>
      </div>

      {/* Recent Places Table */}
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="p-5 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base text-foreground">
              أحدث الأماكن المضافة
            </h3>
            <p className="text-xs text-muted-foreground">
              آخر 10 أماكن تم إدخالها في النظام
            </p>
          </div>
          <Link
            href="/dashboard/places"
            className="text-xs font-semibold text-primary hover:underline"
          >
            عرض الكل ←
          </Link>
        </div>

        {recentPlaces.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">
            <p className="text-sm">لا توجد أماكن مضافة حديثاً</p>
            <Link
              href="/dashboard/places/new"
              className="inline-block mt-3 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium"
            >
              إضافة أول مكان الآن
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                <tr>
                  <th className="p-3.5 font-medium">الاسم</th>
                  <th className="p-3.5 font-medium">النوع</th>
                  <th className="p-3.5 font-medium">المنطقة</th>
                  <th className="p-3.5 font-medium">الهاتف</th>
                  <th className="p-3.5 font-medium">حالة الإدخال</th>
                  <th className="p-3.5 font-medium">تاريخ الإضافة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recentPlaces.map((place: any) => (
                  <tr
                    key={place.id}
                    className="hover:bg-muted/30 transition-colors"
                  >
                    <td className="p-3.5">
                      <Link
                        href={`/dashboard/places/${place.id}`}
                        className="font-medium text-foreground hover:text-primary"
                      >
                        {place.name}
                      </Link>
                      {place.nameAr && (
                        <span className="block text-xs text-muted-foreground">
                          {place.nameAr}
                        </span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <PlaceTypeBadge type={place.type} />
                    </td>
                    <td className="p-3.5 text-muted-foreground">
                      {place.district || '—'}
                    </td>
                    <td className="p-3.5 text-muted-foreground">
                      {place.phone || '—'}
                    </td>
                    <td className="p-3.5">
                      <PlaceStatusBadge status={place.entryStatus} />
                    </td>
                    <td className="p-3.5 text-xs text-muted-foreground">
                      {new Date(place.createdAt).toLocaleDateString('ar-EG')}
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
