import { I18nManager, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { Text } from '@/components/ui'
import { useArea } from '@/hooks/useArea'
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
  return (
    <View style={styles.row}>
      <Glass
        solid={solid}
        radius={radius.pill}
        accessibilityLabel="رجوع"
        onPress={() => router.back()}
        style={styles.circle}
      >
        <Ionicons
          name={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
          size={24}
          color={colors.ink}
        />
      </Glass>
      {area.data ? (
        <Glass
          solid={solid}
          radius={radius.pill}
          accessibilityLabel={`المنطقة: ${area.data.nameAr}`}
          accessibilityHint="غيّر المنطقة"
          onPress={() => router.push('/areas')}
          style={styles.areaPill}
        >
          <Ionicons name="location" size={18} color={colors.brandText} />
          <Text variant="label" dense numberOfLines={1} style={styles.areaName}>
            {area.data.nameAr}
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
