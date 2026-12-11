import { ContextBand, type IconName } from '@/components/ui'

export interface ContextCardProps {
  icon: IconName
  title: string
  caption: string
  onPress: () => void
  /** Presentational extras for the Mada band. */
  kicker?: string
  count?: string
  countUnit?: string
}

/** Home's one time-aware card: the Mada context band (see ContextBand). */
export function ContextCard({
  icon,
  title,
  caption,
  onPress,
  kicker,
  count,
  countUnit,
}: ContextCardProps) {
  return (
    <ContextBand
      icon={icon}
      title={title}
      caption={caption}
      onPress={onPress}
      kicker={kicker}
      count={count}
      countUnit={countUnit}
    />
  )
}
