import { EmptyState } from '@/components/ui'

export default function Home() {
  return (
    <EmptyState
      icon="home-outline"
      title="نظرة سريعة على نشاطك"
      description="هنا هتشوف حالة نشاطك النهارده وآخر التحديثات."
      badge="قريباً"
    />
  )
}
