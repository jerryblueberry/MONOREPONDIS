import React, { useMemo } from 'react';
import { Calendar, Plus, Pencil, Trash2 } from 'lucide-react';
import { Button } from '../../ui/button/button';
import { Badge } from '../../ui/badge/badge';

const calculateDaysDifference = (startDate, endDate) => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffTime = Math.abs(end - start);
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
};

const formatDate = (date, compact = false) => {
  const dateObj = new Date(date);
  if (compact) {
    return dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  return dateObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};

const formatDateRange = (startDate, endDate) => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (start.toDateString() === end.toDateString()) return formatDate(startDate);
  return `${formatDate(startDate, true)} – ${formatDate(endDate, true)}`;
};

const isDateInRange = (date, startDate, endDate) => {
  const checkDate = new Date(date);
  const start = new Date(startDate);
  const end = new Date(endDate);
  checkDate.setHours(0, 0, 0, 0);
  start.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  return checkDate >= start && checkDate <= end;
};

const getDaysUntilHoliday = (startDate) => {
  const today = new Date();
  const start = new Date(startDate);
  today.setHours(0, 0, 0, 0);
  start.setHours(0, 0, 0, 0);
  return Math.ceil((start - today) / (1000 * 60 * 60 * 24));
};

const getHolidayStatus = (startDate, endDate) => {
  const today = new Date();
  const end = new Date(endDate);
  if (isDateInRange(today, startDate, endDate)) return 'ongoing';
  if (end < today) return 'past';
  return 'upcoming';
};

const statusBadge = (status, daysUntil) => {
  if (status === 'ongoing') return { variant: 'warning', label: 'Now' };
  if (status === 'past') return { variant: 'gray', label: 'Past' };
  if (daysUntil === 0) return { variant: 'brand', label: 'Today' };
  if (daysUntil === 1) return { variant: 'brand', label: 'Tomorrow' };
  if (daysUntil <= 7) return { variant: 'brand', label: `${daysUntil}d` };
  return { variant: 'gray', label: `${daysUntil}d` };
};

const HolidayDisplaySection = ({
  upcomingHolidays,
  holidaysLoading,
  holidaysError,
  setOpenHolidayDialog,
  setEditingHoliday,
  deleteHoliday,
}) => {
  const sortedHolidays = useMemo(() => {
    if (!upcomingHolidays || upcomingHolidays.length === 0) return [];
    return [...upcomingHolidays].sort((a, b) => new Date(a.startDate) - new Date(b.startDate));
  }, [upcomingHolidays]);

  if (holidaysLoading) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true">
        {[0, 1].map((item) => (
          <div key={item} className="h-16 animate-pulse rounded-md bg-bg-secondary" />
        ))}
      </div>
    );
  }

  if (holidaysError) {
    return (
      <p className="text-body-sm text-fg-error" role="alert">
        Failed to load holidays
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {sortedHolidays.length > 0 ? (
          <Badge size="lg" variant="gray" fill="subtle">
            {sortedHolidays.length} scheduled
          </Badge>
        ) : (
          <p className="text-body-sm text-fg-secondary">Optional</p>
        )}
        <Button
          type="button"
          variant="primary"
          size="lg"
          className="w-full cursor-pointer sm:w-auto"
          leadingIcon={<Plus aria-hidden="true" />}
          onClick={() => setOpenHolidayDialog(true)}
        >
          Add time off
        </Button>
      </div>

      {sortedHolidays.length === 0 ? (
        <div className="rounded-md border border-dashed border-border-strong bg-bg-secondary px-4 py-8 text-center">
          <Calendar className="mx-auto h-5 w-5 text-fg-tertiary" aria-hidden="true" />
          <p className="mt-3 text-body-md font-medium text-fg-primary">No time off scheduled</p>
          <p className="mt-1 text-body-sm text-fg-secondary">Add days when you are unavailable</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {sortedHolidays.map((holiday) => {
            const status = getHolidayStatus(holiday.startDate, holiday.endDate);
            const daysUntil = getDaysUntilHoliday(holiday.startDate);
            const duration = calculateDaysDifference(holiday.startDate, holiday.endDate);
            const badge = statusBadge(status, daysUntil);
            const isPast = status === 'past';
            const month = new Date(holiday.startDate).toLocaleDateString('en-US', { month: 'short' });
            const day = new Date(holiday.startDate).getDate();

            return (
              <li
                key={holiday._id}
                className={`flex items-center gap-3 rounded-md border border-border-default bg-bg-primary p-3 ${isPast ? 'opacity-60' : ''}`}
              >
                <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-md bg-bg-secondary">
                  <span className="text-body-sm uppercase text-fg-tertiary">{month}</span>
                  <span className="text-body-md font-medium tabular-nums text-fg-primary">{day}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-body-sm font-medium text-fg-primary">{holiday.name}</p>
                    <Badge size="lg" variant={badge.variant} fill="subtle">{badge.label}</Badge>
                  </div>
                  <p className="mt-1 text-body-sm tabular-nums text-fg-secondary">
                    {formatDateRange(holiday.startDate, holiday.endDate)} · {duration}d
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    aria-label={`Edit ${holiday.name}`}
                    onClick={() => {
                      setEditingHoliday(holiday);
                      setOpenHolidayDialog(true);
                    }}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${holiday.name}`}
                    onClick={() => deleteHoliday(holiday._id)}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-error-subtle hover:text-fg-error focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default HolidayDisplaySection;
