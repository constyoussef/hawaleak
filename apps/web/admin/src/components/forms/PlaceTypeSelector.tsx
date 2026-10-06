import { useTranslations } from 'next-intl'
import { PlaceType } from '@hawaleak/types'
import { Link } from '@/i18n/navigation'
import { PLACE_TYPE_ICONS } from '@/components/places/PlaceTypeBadge'

const COLORS: Record<PlaceType, string> = {
  [PlaceType.RESTAURANT]:
    'from-orange-500/10 to-amber-500/10 border-orange-500/30 hover:border-orange-500',
  [PlaceType.CAFE]:
    'from-amber-500/10 to-yellow-500/10 border-amber-500/30 hover:border-amber-500',
  [PlaceType.PHARMACY]:
    'from-cyan-500/10 to-blue-500/10 border-cyan-500/30 hover:border-cyan-500',
  [PlaceType.CLINIC]:
    'from-blue-500/10 to-indigo-500/10 border-blue-500/30 hover:border-blue-500',
  [PlaceType.BARBERSHOP]:
    'from-purple-500/10 to-pink-500/10 border-purple-500/30 hover:border-purple-500',
  [PlaceType.GYM]:
    'from-rose-500/10 to-red-500/10 border-rose-500/30 hover:border-rose-500',
}

export const PlaceTypeSelector: React.FC = () => {
  const t = useTranslations('entry.typeSelector')
  const tTypes = useTranslations('placeTypes')

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">{t('title')}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t('subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Object.values(PlaceType).map((type) => (
          <Link
            key={type}
            href={{ pathname: '/entry/places/new', query: { type } }}
            className={`p-6 rounded-2xl border bg-gradient-to-br text-start transition-all transform hover:-translate-y-1 hover:shadow-lg flex flex-col justify-between ${COLORS[type]}`}
          >
            <span className="text-4xl mb-4">{PLACE_TYPE_ICONS[type]}</span>
            <div>
              <h3 className="font-bold text-lg text-foreground mb-1">
                {tTypes(type)}
              </h3>
              <p className="text-xs text-muted-foreground">
                {t(`hints.${type}`)}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
