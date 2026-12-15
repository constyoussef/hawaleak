import {
  Activity,
  BarChart3,
  ClipboardCheck,
  ClipboardList,
  ArrowLeftRight,
  Building2,
  LayoutDashboard,
  ListChecks,
  Bike,
  Map as MapIcon,
  PackageCheck,
  MapPin,
  PhoneCall,
  ShieldCheck,
  Settings,
  Target,
  Shapes,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { UserRole } from '@hawaleak/types'
import type { StaffRole } from '@/lib/auth/roles'

/** `flag`: hidden unless the API reports it on (GET /health). */
export type NavItem = { href: string; key: string; icon: LucideIcon; flag?: 'riders' }
export type NavGroup = { key: string; roles: StaffRole[]; items: NavItem[] }

/** Sidebar groups. Hiding a group is UX only — layouts re-check the role. */
export const NAV_GROUPS: NavGroup[] = [
  {
    key: 'groupAdmin',
    roles: [UserRole.ADMIN],
    items: [
      { href: '/dashboard', key: 'dashboard', icon: LayoutDashboard },
      { href: '/users', key: 'users', icon: Users },
      { href: '/categories', key: 'categories', icon: Shapes },
      { href: '/areas', key: 'areas', icon: MapIcon },
      { href: '/reviews', key: 'reviews', icon: ClipboardCheck },
      { href: '/transfers', key: 'transfers', icon: ArrowLeftRight },
      { href: '/riders', key: 'riders', icon: Bike, flag: 'riders' },
      { href: '/delivery', key: 'delivery', icon: PackageCheck, flag: 'riders' },
      { href: '/changes', key: 'changes', icon: PhoneCall },
      { href: '/reports', key: 'reports', icon: BarChart3 },
      { href: '/usage', key: 'usage', icon: Activity },
      { href: '/targets', key: 'targets', icon: Target },
      { href: '/plans', key: 'plans', icon: ListChecks },
      { href: '/settings', key: 'settings', icon: Settings },
    ],
  },
  {
    key: 'groupEntry',
    roles: [UserRole.ADMIN, UserRole.DATA_ENTRY],
    items: [
      { href: '/entry', key: 'entryOverview', icon: ClipboardList },
      { href: '/entry/places', key: 'places', icon: MapPin },
      { href: '/entry/buildings', key: 'buildings', icon: Building2 },
      { href: '/entry/qa', key: 'qa', icon: ShieldCheck },
    ],
  },
]

/** Exact match for section roots, prefix match for everything else. */
export function isActive(pathname: string, href: string) {
  if (href === '/dashboard' || href === '/entry') return pathname === href
  return pathname === href || pathname.startsWith(`${href}/`)
}
