'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Plus } from 'lucide-react'

export const Topbar: React.FC = () => {
  const pathname = usePathname()

  const getPageTitle = () => {
    if (pathname === '/dashboard') return 'لوحة التحكم - النظرة العامة'
    if (pathname === '/dashboard/places') return 'إدارة الأماكن والمؤسسات'
    if (pathname === '/dashboard/places/new') return 'إضافة مكان جديد'
    if (pathname.includes('/dashboard/places/')) return 'تعديل بيانات المكان'
    if (pathname === '/dashboard/users') return 'إدارة المستخدمين'
    if (pathname === '/dashboard/settings') return 'إعدادات النظام'
    return 'لوحة التحكم'
  }

  const isPlacesPage = pathname === '/dashboard/places'

  return (
    <header
      className="h-16 border-b border-border bg-card/50 backdrop-blur px-6 flex items-center justify-between dir-rtl"
      dir="rtl"
    >
      <div>
        <h2 className="font-bold text-lg text-foreground">{getPageTitle()}</h2>
      </div>

      <div className="flex items-center gap-3">
        {isPlacesPage && (
          <Link
            href="/dashboard/places/new"
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity shadow-sm"
          >
            <Plus size={16} />
            <span>إضافة مكان جديد</span>
          </Link>
        )}
      </div>
    </header>
  )
}
