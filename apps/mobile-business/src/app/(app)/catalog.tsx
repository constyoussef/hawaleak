import { EmptyState } from '@/components/ui'
import { useBranchText } from '@/i18n/branch'

export default function Catalog() {
  const t = useBranchText().catalog
  return <EmptyState icon="list-outline" title={t.title} description={t.description} badge={t.badge} />
}
