import { ChevronLeft } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { PlaceType } from '@hawaleak/types'
import { PageHeader } from '@hawaleak/ui'
import { Link } from '@/i18n/navigation'
import { PlaceTypeIcon } from '@/components/places/PlaceTypeBadge'

export const PlaceTypeSelector: React.FC = () => {
  const t = useTranslations('entry.typeSelector')
  const tTypes = useTranslations('placeTypes')

  return (
    <>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Object.values(PlaceType).map((type) => (
          <li key={type}>
            <Link
              href={{ pathname: '/entry/places/new', query: { type } }}
              className="group flex h-full items-center gap-4 rounded-lg border border-separator bg-surface p-5 transition-colors hover:border-ink-3/50 hover:bg-surface-2/50"
            >
              <PlaceTypeIcon type={type} className="size-12 rounded-md [&_svg]:size-6" />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold text-ink">{tTypes(type)}</span>
                <span className="mt-0.5 block text-sm leading-6 text-ink-2">{t(`hints.${type}`)}</span>
              </span>
              <ChevronLeft aria-hidden className="size-5 shrink-0 text-ink-3 transition-transform group-hover:-translate-x-0.5 ltr:rotate-180 ltr:group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
