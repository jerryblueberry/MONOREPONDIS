import { useMemo } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../ui/button/button';
import StatusChip from './StatusChip';
import { cn } from '../../lib/cn';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function dayKey(date) {
  return format(date, 'yyyy-MM-dd');
}

/**
 * Month grid of care sessions / timesheets. Click a chip to open the record.
 */
export default function SessionCalendar({
  month,
  onMonthChange,
  items = [],
  loading = false,
  onSelect,
  getTitle = (row) => row.clientName || 'Session',
  emptyLabel = 'No sessions in this month',
  className,
}) {
  const monthDate = month instanceof Date && !Number.isNaN(month.getTime())
    ? month
    : new Date();

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(monthDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(monthDate), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [monthDate]);

  const byDay = useMemo(() => {
    const map = new Map();
    for (const row of items) {
      if (!row?.clockIn) continue;
      const key = dayKey(new Date(row.clockIn));
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(row);
    }
    for (const list of map.values()) {
      list.sort((a, b) => new Date(a.clockIn) - new Date(b.clockIn));
    }
    return map;
  }, [items]);

  const today = new Date();

  return (
    <section
      className={cn(
        'flex min-h-0 flex-1 flex-col overflow-hidden rounded-sm border border-border-default bg-bg-elevated',
        className,
      )}
      aria-label="Session calendar"
      aria-busy={loading || undefined}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-default px-4 py-3 sm:px-5">
        <h2 className="text-body-md font-semibold text-fg-primary">
          {format(monthDate, 'MMMM yyyy')}
        </h2>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="cursor-pointer"
            aria-label="Previous month"
            onClick={() => onMonthChange?.(subMonths(monthDate, 1))}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="cursor-pointer"
            onClick={() => onMonthChange?.(startOfMonth(new Date()))}
          >
            Today
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="cursor-pointer"
            aria-label="Next month"
            onClick={() => onMonthChange?.(addMonths(monthDate, 1))}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-7 border-b border-border-default bg-bg-secondary">
        {WEEKDAYS.map((label) => (
          <div
            key={label}
            className="px-2 py-2 text-center text-body-sm font-medium text-fg-secondary"
          >
            {label}
          </div>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {loading ? (
          <div className="grid grid-cols-7 auto-rows-[minmax(6.5rem,1fr)]">
            {days.map((day) => (
              <div
                key={day.toISOString()}
                className="border-b border-r border-border-default p-2"
              >
                <div className="h-3 w-8 animate-pulse rounded-sm bg-bg-tertiary" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-7 auto-rows-[minmax(6.5rem,1fr)]">
            {days.map((day) => {
              const key = dayKey(day);
              const dayItems = byDay.get(key) || [];
              const inMonth = isSameMonth(day, monthDate);
              const isToday = isSameDay(day, today);
              return (
                <div
                  key={key}
                  className={cn(
                    'flex min-h-[6.5rem] flex-col gap-1 border-b border-r border-border-default p-1.5 sm:p-2',
                    !inMonth && 'bg-bg-secondary/60',
                  )}
                >
                  <span
                    className={cn(
                      'inline-flex h-6 w-6 items-center justify-center rounded-sm text-body-sm tabular-nums',
                      isToday
                        ? 'bg-bg-brand-solid font-semibold text-fg-on-brand'
                        : inMonth
                          ? 'text-fg-primary'
                          : 'text-fg-tertiary',
                    )}
                  >
                    {format(day, 'd')}
                  </span>
                  <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-hidden">
                    {dayItems.slice(0, 3).map((row) => (
                      <li key={row._id}>
                        <button
                          type="button"
                          onClick={() => onSelect?.(row)}
                          className="flex w-full cursor-pointer flex-col gap-0.5 rounded-sm border border-border-default bg-bg-primary px-1.5 py-1 text-left hover:border-border-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                        >
                          <span className="truncate text-body-sm font-medium text-fg-primary">
                            {getTitle(row)}
                          </span>
                          <span className="flex items-center justify-between gap-1">
                            <span className="tabular-nums text-body-sm text-fg-tertiary">
                              {format(new Date(row.clockIn), 'h:mm a')}
                            </span>
                            <StatusChip status={row.status} className="scale-90 origin-right" />
                          </span>
                        </button>
                      </li>
                    ))}
                    {dayItems.length > 3 ? (
                      <li className="px-1 text-body-sm text-fg-secondary">
                        +{dayItems.length - 3} more
                      </li>
                    ) : null}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
        {!loading && items.length === 0 ? (
          <p className="border-t border-border-default px-4 py-6 text-center text-body-sm text-fg-secondary">
            {emptyLabel}
          </p>
        ) : null}
      </div>
    </section>
  );
}
