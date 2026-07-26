'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, MapPin, Users, Settings, LogOut } from 'lucide-react'

const navItems = [
  { href: '/dashboard', label: 'الرئيسية', icon: LayoutDashboard },
  { href: '/dashboard/places', label: 'الأماكن', icon: MapPin },
  { href: '/dashboard/users', label: 'المستخدمون', icon: Users },
  { href: '/dashboard/settings', label: 'الإعدادات', icon: Settings },
]

export const Sidebar: React.FC = () => {
  const pathname = usePathname()

  return (
    <aside
      className="w-64 border-l border-border bg-card text-card-foreground flex flex-col justify-between p-4 min-h-screen dir-rtl"
      dir="rtl"
    >
      <div>
        {/* Brand Header */}
        <div className="flex items-center gap-3 px-3 py-4 mb-4 border-b border-border">
          <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center font-bold text-lg">
            H
          </div>
          <div>
            <h1 className="font-bold text-base leading-tight">حواليك أدمن</h1>
            <span className="text-xs text-muted-foreground">
              Hawaleak Super Admin
            </span>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive =
              pathname === item.href ||
              (item.href !== '/dashboard' && pathname.startsWith(item.href))

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                }`}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>
      </div>

      {/* Admin User Profile & Logout */}
      <div className="border-t border-border pt-4">
        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-muted/40">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs">
              AD
            </div>
            <div>
              <p className="text-xs font-semibold text-foreground">
                مدير النظام
              </p>
              <p className="text-[10px] text-muted-foreground">
                admin@hawaleak.com
              </p>
            </div>
          </div>
          <button
            onClick={() => alert('تسجيل الخروج')}
            className="p-1.5 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
            title="تسجيل الخروج"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </aside>
  )
}
