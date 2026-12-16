import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { EmptyState, ErrorState, type IconName } from '@/components/ui'
import { useWorldsSharedStrings } from '@/i18n/worldsShared'
import { space, useTheme } from '@/theme'

/** The end of a paged list: a spinner while the next page loads, a retry when it failed. */
export function PagingFooter({
  fetching,
  failed,
  onRetry,
}: {
  fetching: boolean
  failed: boolean
  onRetry: () => void
}) {
  const { colors } = useTheme()
  if (fetching) return <ActivityIndicator color={colors.brandText} style={styles.footer} />
  if (failed) return <ErrorState onRetry={onRetry} />
  return null
}

/**
 * What a list shows when it has no rows and is not loading: the error with a
 * retry, or an honest empty state whose action clears the filters (when some
 * are on) or opens search.
 */
export function ListEmpty({
  error,
  onRetry,
  anyFilter,
  onClear,
  onSearch,
  title,
  helper,
  helperFiltered,
  icon = 'funnel-outline',
}: {
  error: boolean
  onRetry: () => void
  anyFilter: boolean
  onClear: () => void
  onSearch: () => void
  title: string
  helper: string
  helperFiltered: string
  icon?: IconName
}) {
  const t = useWorldsSharedStrings()
  return (
    <View style={styles.pad}>
      {error ? (
        <ErrorState onRetry={onRetry} />
      ) : (
        <EmptyState
          title={title}
          helper={anyFilter ? helperFiltered : helper}
          icon={icon}
          action={
            anyFilter
              ? { label: t.clearFilters, onPress: onClear }
              : { label: t.search, onPress: onSearch }
          }
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  footer: { paddingVertical: space.lg },
  pad: { paddingHorizontal: space.lg },
})
