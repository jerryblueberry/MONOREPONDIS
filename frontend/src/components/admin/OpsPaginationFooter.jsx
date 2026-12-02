import { ChevronLeft, ChevronRight } from 'lucide-react';
import { filterSelectClass } from './RecordCard';

/**
 * Shared table footer for admin ops list pages.
 */
export default function OpsPaginationFooter({
  page = 1,
  totalPages = 1,
  total,
  limit = 25,
  onPageChange,
  onLimitChange,
  limitOptions = [25, 50, 100],
}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeTotalPages = Math.max(1, Number(totalPages) || 1);
  const hasPrev = safePage > 1;
  const hasNext = safePage < safeTotalPages;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center gap-3 text-body-sm text-fg-secondary">
        {typeof total === 'number' ? (
          <span className="tabular-nums" aria-live="polite">
            {total} result{total === 1 ? '' : 's'}
          </span>
        ) : null}
        {onLimitChange ? (
          <label className="relative flex items-center gap-2">
            Rows
            <span className="relative">
              <select
                className={`${filterSelectClass} min-w-[5.5rem]`}
                value={String(limit)}
                onChange={(e) => onLimitChange(Number(e.target.value))}
                aria-label="Rows per page"
              >
                {limitOptions.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </span>
          </label>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="inline-flex h-10 items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
          onClick={() => onPageChange?.(safePage - 1)}
          disabled={!hasPrev}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Previous
        </button>
        <span className="min-w-24 text-center text-body-sm tabular-nums text-fg-secondary">
          Page {safePage} of {safeTotalPages}
        </span>
        <button
          type="button"
          className="inline-flex h-10 items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
          onClick={() => onPageChange?.(safePage + 1)}
          disabled={!hasNext}
        >
          Next
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
