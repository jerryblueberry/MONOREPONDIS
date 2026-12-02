import { useEffect, useMemo, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { Loader2, Search } from 'lucide-react'
import { Badge } from '../ui/badge'
import { Input } from '../ui/input/input'
import { filterSelectClass } from '../admin/RecordCard'
import {
  MATCHING_SORT_OPTIONS,
  relevanceBadgeVariant,
  useMatchingWorkersInfinite,
} from '../../hooks/useMatchingWorkers'

const workerName = (worker) =>
  [worker.user?.firstName, worker.user?.lastName].filter(Boolean).join(' ') || 'Support worker'

/**
 * Searchable infinite-scroll worker picker for drawers/forms.
 */
const MatchingWorkerPicker = ({
  value = '',
  onChange,
  disabled = false,
  enabled = true,
  sortBy: sortByProp = 'relevance',
}) => {
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [sortBy, setSortBy] = useState(sortByProp)
  const listRef = useRef(null)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  const {
    workers,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
    error,
    verifiedBlocked,
    sortOptions,
  } = useMatchingWorkersInfinite(
    {
      search: debouncedSearch,
      sortBy,
      limit: 20,
    },
    { enabled: enabled && !disabled },
  )

  const options = useMemo(() => sortOptions || MATCHING_SORT_OPTIONS, [sortOptions])

  const handleScroll = (event) => {
    if (!hasNextPage || isFetchingNextPage) return
    const node = event.currentTarget
    const remaining = node.scrollHeight - node.scrollTop - node.clientHeight
    if (remaining < 72) fetchNextPage()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <label className="min-w-0">
          <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Search workers</span>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-tertiary"
              aria-hidden="true"
            />
            <Input
              size="md"
              className="bg-bg-secondary pl-9 focus-within:bg-bg-primary"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, skill, suburb"
              disabled={disabled || verifiedBlocked}
            />
          </div>
        </label>
        <label className="min-w-0">
          <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Sort</span>
          <select
            className={filterSelectClass}
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value)}
            disabled={disabled || verifiedBlocked}
          >
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {verifiedBlocked ? (
        <p className="text-body-sm text-fg-warning">
          Complete client verification to browse workers.
        </p>
      ) : null}

      {isError && !verifiedBlocked ? (
        <p className="text-body-sm text-fg-error" role="alert">
          {error?.response?.data?.message || 'Could not load workers.'}
        </p>
      ) : null}

      <div
        ref={listRef}
        onScroll={handleScroll}
        className="max-h-64 overflow-y-auto rounded-sm border border-border-default bg-bg-primary"
        role="listbox"
        aria-label="Matching workers"
      >
        <button
          type="button"
          role="option"
          aria-selected={!value}
          className={`flex w-full cursor-pointer px-3 py-2.5 text-left text-body-sm ${
            !value ? 'bg-bg-brand-subtle font-medium text-fg-brand' : 'text-fg-secondary hover:bg-bg-secondary'
          }`}
          onClick={() => onChange?.('')}
          disabled={disabled}
        >
          Unassigned
        </button>

        {isLoading ? (
          <p className="flex items-center gap-2 px-3 py-4 text-body-sm text-fg-secondary">
            <Loader2 className="size-4 animate-spin text-fg-brand" aria-hidden="true" />
            Loading workers…
          </p>
        ) : null}

        {!isLoading && workers.length === 0 && !verifiedBlocked ? (
          <p className="px-3 py-4 text-body-sm text-fg-secondary">
            No workers match this search.
          </p>
        ) : null}

        {workers.map((worker) => {
          const id = worker.userId || worker.user?._id
          if (!id) return null
          const selected = String(value) === String(id)
          return (
            <button
              key={worker._id || id}
              type="button"
              role="option"
              aria-selected={selected}
              className={`flex w-full cursor-pointer items-start justify-between gap-3 border-t border-border-default px-3 py-2.5 text-left ${
                selected
                  ? 'bg-bg-brand-subtle'
                  : 'hover:bg-bg-secondary'
              }`}
              onClick={() => onChange?.(String(id))}
              disabled={disabled}
            >
              <span className="min-w-0">
                <span className={`block text-body-sm ${selected ? 'font-medium text-fg-brand' : 'font-medium text-fg-primary'}`}>
                  {workerName(worker)}
                </span>
                <span className="mt-0.5 block text-body-sm text-fg-secondary">
                  {worker.availability?.suburb || '—'}
                  {worker.expectedHourlyRate != null ? ` · $${worker.expectedHourlyRate}/hr` : ''}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                {worker.matchScore != null ? (
                  <span className="text-body-sm font-medium tabular-nums text-fg-brand">
                    {Math.round(worker.matchScore)}%
                  </span>
                ) : null}
                {worker.relevanceLabel ? (
                  <Badge size="lg" fill="subtle" variant={relevanceBadgeVariant(worker.relevanceLabel)}>
                    {worker.relevanceLabel}
                  </Badge>
                ) : null}
              </span>
            </button>
          )
        })}

        {isFetchingNextPage ? (
          <p className="flex items-center gap-2 border-t border-border-default px-3 py-3 text-body-sm text-fg-secondary">
            <Loader2 className="size-4 animate-spin text-fg-brand" aria-hidden="true" />
            Loading more…
          </p>
        ) : null}
      </div>
    </div>
  )
}

MatchingWorkerPicker.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func,
  disabled: PropTypes.bool,
  enabled: PropTypes.bool,
  sortBy: PropTypes.string,
}

export default MatchingWorkerPicker
