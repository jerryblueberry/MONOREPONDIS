import { useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { fetchMatchingWorkers } from '../api/matching'

export const MATCHING_SORT_OPTIONS = [
  { value: 'relevance', label: 'Best match' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'rate', label: 'Hourly rate' },
  { value: 'newest', label: 'Recently active' },
]

export const relevanceBadgeVariant = (label) => {
  const key = String(label || '').toLowerCase()
  if (key.includes('excellent')) return 'success'
  if (key.includes('strong')) return 'brand'
  if (key.includes('good')) return 'brand'
  if (key.includes('fair')) return 'warning'
  return 'gray'
}

/**
 * Infinite talent-pool browse for client matching workers.
 */
export const useMatchingWorkersInfinite = (filters = {}, options = {}) => {
  const {
    search = '',
    location = '',
    maxHourlyRate = '',
    skills = '',
    requireNdisScreening = false,
    sortBy = 'relevance',
    sortOrder = 'desc',
    limit = 20,
  } = filters

  const enabled = options.enabled !== false

  const queryKey = useMemo(
    () => [
      'client-matching-workers',
      {
        search: search || '',
        location: location || '',
        maxHourlyRate: maxHourlyRate || '',
        skills: skills || '',
        requireNdisScreening: Boolean(requireNdisScreening),
        sortBy,
        sortOrder,
        limit,
      },
    ],
    [search, location, maxHourlyRate, skills, requireNdisScreening, sortBy, sortOrder, limit],
  )

  const query = useInfiniteQuery({
    queryKey,
    enabled,
    initialPageParam: 1,
    queryFn: async ({ pageParam = 1 }) => {
      const response = await fetchMatchingWorkers({
        page: pageParam,
        limit,
        search: search || undefined,
        location: location || undefined,
        maxHourlyRate: maxHourlyRate || undefined,
        skills: skills || undefined,
        requireNdisScreening: requireNdisScreening ? 'true' : undefined,
        sortBy,
        sortOrder,
      })
      return response
    },
    getNextPageParam: (lastPage) => {
      const pagination = lastPage?.data?.pagination
      if (!pagination?.hasNext) return undefined
      return (pagination.currentPage || 1) + 1
    },
    staleTime: 30_000,
    retry: false,
  })

  const workers = useMemo(
    () => (query.data?.pages || []).flatMap((page) => page?.data?.workers || []),
    [query.data?.pages],
  )

  const pagination = query.data?.pages?.[query.data.pages.length - 1]?.data?.pagination || null
  const filtersMeta = query.data?.pages?.[0]?.data?.filters || null
  const sortOptions = filtersMeta?.sortOptions?.length
    ? filtersMeta.sortOptions
    : MATCHING_SORT_OPTIONS

  const firstError = query.error
  const verifiedBlocked =
    firstError?.response?.status === 403
    || String(firstError?.response?.data?.message || '').toLowerCase().includes('verification')

  return {
    ...query,
    workers,
    pagination,
    filtersMeta,
    sortOptions,
    verifiedBlocked,
    totalResults: pagination?.totalResults ?? workers.length,
  }
}
