import Link from 'next/link'
import { PlaceStatusBadge } from '@/components/places/PlaceStatusBadge'
import { PlaceTypeBadge } from '@/components/places/PlaceTypeBadge'
import { PlaceType, EntryStatus } from '@hawaleak/types'
import { Search, Plus, Edit, Trash2 } from 'lucide-react'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'

async function getPlaces(searchParams: {
  page?: string
  type?: string
  status?: string
  search?: string
}) {
  const page = searchParams.page || '1'
  const type = searchParams.type || ''
  const status = searchParams.status || ''
  const search = searchParams.search || ''

  const query = new URLSearchParams({
    page,
    pageSize: '15',
    ...(type && { type }),
    ...(status && { status }),
    ...(search && { search }),
  })

  try {
    const res = await fetch(`${API_URL}/places?${query.toString()}`, {
      cache: 'no-store',
    })
    if (!res.ok) return { items: [], total: 0, page: 1, totalPages: 1 }
    return res.json()
  } catch {
    return { items: [], total: 0, page: 1, totalPages: 1 }
  }
}

export default async function PlacesTablePage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string
    type?: string
    status?: string
    search?: string
  }>
}) {
  const resolvedSearchParams = await searchParams
  const data = await getPlaces(resolvedSearchParams)

  return (
    <div className="space-y-6 dir-rtl" dir="rtl">
      {/* Top Filter Bar */}
      <div className="rounded-xl border border-border bg-card p-4 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Search Input */}
        <form className="w-full md:w-80 relative flex items-center">
          <input
            type="text"
            name="search"
            defaultValue={resolvedSearchParams.search || ''}
            placeholder="بحث باسم المكان..."
            className="w-full pl-3 pr-9 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <Search
            size={16}
            className="absolute right-3 text-muted-foreground pointer-events-none"
          />
        </form>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Type Filter */}
          <form method="GET" className="flex items-center gap-2">
            <input
              type="hidden"
              name="search"
              value={resolvedSearchParams.search || ''}
            />
            <input
              type="hidden"
              name="status"
              value={resolvedSearchParams.status || ''}
            />
            <select
              name="type"
              defaultValue={resolvedSearchParams.type || ''}
              className="px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">كل الأنواع</option>
              <option value={PlaceType.RESTAURANT}>مطعم</option>
              <option value={PlaceType.CAFE}>كافيه</option>
              <option value={PlaceType.PHARMACY}>صيدلية</option>
              <option value={PlaceType.CLINIC}>عيادة</option>
              <option value={PlaceType.BARBERSHOP}>صالون حلاقة</option>
              <option value={PlaceType.GYM}>جيم</option>
            </select>
            <button
              type="submit"
              className="px-3 py-2 rounded-lg bg-accent text-accent-foreground text-xs font-medium"
            >
              تصفية
            </button>
          </form>

          {/* Entry Status Filter */}
          <form method="GET" className="flex items-center gap-2">
            <input
              type="hidden"
              name="search"
              value={resolvedSearchParams.search || ''}
            />
            <input
              type="hidden"
              name="type"
              value={resolvedSearchParams.type || ''}
            />
            <select
              name="status"
              defaultValue={resolvedSearchParams.status || ''}
              className="px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">كل الحالات</option>
              <option value={EntryStatus.NOT_STARTED}>لم يبدأ</option>
              <option value={EntryStatus.IN_PROGRESS}>قيد العمل</option>
              <option value={EntryStatus.COMPLETE}>مكتمل</option>
              <option value={EntryStatus.NEEDS_REVIEW}>يحتاج مراجعة</option>
            </select>
            <button
              type="submit"
              className="px-3 py-2 rounded-lg bg-accent text-accent-foreground text-xs font-medium"
            >
              تصفية
            </button>
          </form>

          {/* Add Place CTA */}
          <Link
            href="/dashboard/places/new"
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity shadow-sm mr-auto"
          >
            <Plus size={16} />
            <span>إضافة مكان</span>
          </Link>
        </div>
      </div>

      {/* Main Places Table */}
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        {data.items.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">
            <p className="text-sm">لا توجد أماكن مطابقة للبحت</p>
            <Link
              href="/dashboard/places/new"
              className="inline-block mt-3 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium"
            >
              إضافة مكان جديد الآن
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
                  <th className="p-3.5 font-medium">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((place: any) => (
                  <tr
                    key={place.id}
                    className="hover:bg-muted/30 transition-colors"
                  >
                    <td className="p-3.5">
                      <Link
                        href={`/dashboard/places/${place.id}`}
                        className="font-semibold text-foreground hover:text-primary"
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
                    <td className="p-3.5">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/dashboard/places/${place.id}`}
                          className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
                          title="تعديل"
                        >
                          <Edit size={16} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {data.totalPages > 1 && (
          <div className="p-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>
              صفحة {data.page} من {data.totalPages} (إجمالي {data.total} مكان)
            </span>
            <div className="flex items-center gap-2">
              {data.page > 1 && (
                <Link
                  href={`/dashboard/places?page=${data.page - 1}`}
                  className="px-3 py-1.5 rounded-md border border-border bg-background hover:bg-accent"
                >
                  السابق
                </Link>
              )}
              {data.page < data.totalPages && (
                <Link
                  href={`/dashboard/places?page=${data.page + 1}`}
                  className="px-3 py-1.5 rounded-md border border-border bg-background hover:bg-accent"
                >
                  التالي
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
