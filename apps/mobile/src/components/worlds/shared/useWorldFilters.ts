import { useCallback, useMemo, useState } from 'react'
import type { Category } from '@hawaleak/types'
import { flattenBrowse, useBrowse, type BrowseParams } from '@/hooks/useBrowse'
import type { AttrChip } from '@/lib/categories'

/** The three columns the browse API filters on besides field values. */
export type FlagKey = 'openNow' | 'open24h' | 'delivery'

export interface WorldFilterOptions {
  /** The route's `?openNow=` param: "1" on, "0" off, anything else uses the default. */
  openNowParam?: string
  /** Whether "فاتح دلوقتي" starts on. */
  openNowDefault?: boolean
}

/**
 * Filter state every world shares: the three flags and one value per
 * filterable field (picking another option of a field replaces the first).
 * What a world offers as filters is its choice; what the API accepts is the
 * category's `filterable` fields only.
 */
export function useWorldFilters({ openNowParam, openNowDefault = true }: WorldFilterOptions = {}) {
  const [flags, setFlags] = useState<Record<FlagKey, boolean>>({
    openNow: openNowParam === '1' ? true : openNowParam === '0' ? false : openNowDefault,
    open24h: false,
    delivery: false,
  })
  const [attrs, setAttrs] = useState<Record<string, string>>({})

  const toggleFlag = useCallback((k: FlagKey) => setFlags((f) => ({ ...f, [k]: !f[k] })), [])
  const setAttr = useCallback(
    (key: string, value: string | null) =>
      setAttrs(({ [key]: _old, ...rest }) => (value === null ? rest : { ...rest, [key]: value })),
    [],
  )
  const toggleAttr = useCallback(
    (chip: Pick<AttrChip, 'key' | 'value'>) =>
      setAttrs(({ [chip.key]: current, ...rest }) =>
        current === chip.value ? rest : { ...rest, [chip.key]: chip.value },
      ),
    [],
  )
  const clear = useCallback(() => {
    setFlags({ openNow: false, open24h: false, delivery: false })
    setAttrs({})
  }, [])
  const anyFilter = flags.openNow || flags.open24h || flags.delivery || Object.keys(attrs).length > 0

  return { flags, attrs, toggleFlag, setAttr, toggleAttr, clear, anyFilter }
}

export type WorldFilters = ReturnType<typeof useWorldFilters>

/** One category's places for a world: the browse query with its pages flattened and the paging helpers. */
export function useWorldList(
  category: Category | undefined,
  filters: Pick<WorldFilters, 'flags' | 'attrs'>,
  extra: Pick<BrowseParams, 'pageSize'> & { enabled?: boolean } = {},
) {
  const { enabled = true, ...params } = extra
  const query = useBrowse(
    { category: category?.slug, attrs: filters.attrs, ...filters.flags, ...params },
    { enabled: !!category && enabled },
  )
  /** The loaded pages, each as the server ordered it. */
  const pages = useMemo(() => query.data?.pages.map((p) => p.items) ?? [], [query.data])
  const { items, usedLocation, total } = useMemo(() => flattenBrowse(query.data), [query.data])
  const refreshing = query.isRefetching && !query.isFetchingNextPage
  const loadMore = () => {
    if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage()
  }
  return { query, items, pages, usedLocation, total, refreshing, loadMore }
}
