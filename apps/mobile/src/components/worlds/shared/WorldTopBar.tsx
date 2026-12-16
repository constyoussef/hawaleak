import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useLocale } from '@hawaleak/i18n'
import { Text } from '@/components/ui'
import { useArea } from '@/hooks/useArea'
import { useWorldsSharedStrings } from '@/i18n/worldsShared'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { Glass } from './Glass'

export interface WorldTopBarProps {
  /** Scheme-following panels (light worlds) instead of Ember's glass. */
  solid?: boolean
}

/** Back button and the area pill, the top row every world's list opens with. */
export function WorldTopBar({ solid = false }: WorldTopBarProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const area = useArea()
  const { locale, isRTL } = useLocale()
  const t = useWorldsSharedStrings()
  const areaName = area.data
    ? locale === 'en'
      ? area.data.nameEn || area.data.nameAr
      : area.data.nameAr
    : null
  return (
    <View style={styles.row}>
      <Glass
        solid={solid}
        radius={radius.pill}
        accessibilityLabel={t.back}
        onPress={() => router.back()}
        style={styles.circle}
      >
        <Ionicons
          name={isRTL ? 'chevron-forward' : 'chevron-back'}
          size={24}
          color={colors.ink}
        />
      </Glass>
      {areaName ? (
        <Glass
          solid={solid}
          radius={radius.pill}
          accessibilityLabel={t.areaButtonLabel({ name: areaName })}
          accessibilityHint={t.areaButtonHint}
          onPress={() => router.push('/areas')}
          style={styles.areaPill}
        >
          <Ionicons name="location" size={18} color={colors.brandText} />
          <Text variant="label" dense numberOfLines={1} style={styles.areaName}>
            {areaName}
          </Text>
        </Glass>
      ) : null}
    </View>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: space.md,
      paddingHorizontal: space.lg,
    },
    circle: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    areaPill: {
      flexShrink: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs + 2,
      minHeight: 44,
      paddingHorizontal: space.lg,
    },
    areaName: { flexShrink: 1 },
  })
