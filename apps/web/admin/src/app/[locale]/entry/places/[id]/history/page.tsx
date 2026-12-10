import { ArrowRight, History } from 'lucide-react'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { UserRole } from '@hawaleak/types'
import { Button, EmptyState, PageHeader } from '@hawaleak/ui'
import { Link } from '@/i18n/navigation'
import { ChangeLogTable } from '@/components/changes/ChangeLogTable'
import { ApiError, apiFetch } from '@/lib/api'
import { requireRole } from '@/lib/auth/session'
import { getCategories } from '@/lib/categories'
import { getPlaceChanges } from '@/lib/changes'

async function getPlace(id: string) {
  try {
    return await apiFetch<{
      name: string
      nameAr: string | null
      categoryId: string
    }>(`/places/${encodeURIComponent(id)}`)
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

/** A place's change log (M1.4): every field change, with revert. ADMIN only. */
export default async function PlaceHistoryPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>
}) {
  await requireRole(UserRole.ADMIN)
  const { locale, id } = await params
  const [place, t, categories] = await Promise.all([
    getPlace(id),
    getTranslations('admin.changes'),
    getCategories(),
  ])
  if (!place) notFound()
  const { items } = await getPlaceChanges(id)
  const attributeLabels = Object.fromEntries(
    (categories.find((c) => c.id === place.categoryId)?.attributes ?? []).map(
      (a) => [a.key, locale === 'ar' ? a.labelAr : a.labelEn],
    ),
  )

  return (
    <div className="space-y-4">
      <PageHeader
        className="mb-2"
        eyebrow={
          <Button asChild variant="link" size="sm" className="text-ink-2">
            <Link href={`/entry/places/${id}`}>
              <ArrowRight aria-hidden className="ltr:rotate-180" />
              {t('backToPlace')}
            </Link>
          </Button>
        }
        title={t('historyTitle', {
          name: (locale === 'ar' && place.nameAr) || place.name,
        })}
        description={t('historySubtitle')}
      />
      {items.length === 0 ? (
        <EmptyState icon={<History />} title={t('historyEmpty')} />
      ) : (
        <ChangeLogTable changes={items} attributeLabels={attributeLabels} />
      )}
    </div>
  )
}
