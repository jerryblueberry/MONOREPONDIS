import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import {
  DAYS_OF_WEEK,
  DayTimeLines,
  ScheduleEmptyState,
  ScheduleShell,
} from './scheduleShared';

const TimeslotList = ({ groupedSlots = {}, onEditOpen, isLoading = false, error = null }) => {
  const days = useMemo(
    () => DAYS_OF_WEEK.map((day) => ({
      day,
      slots: Array.isArray(groupedSlots[day]) ? groupedSlots[day] : [],
    })),
    [groupedSlots],
  );

  const hasAnySlots = days.some(({ slots }) => slots.length > 0);

  if (isLoading) {
    return (
      <div className="h-40 animate-pulse rounded-md border border-border-default bg-bg-primary" aria-hidden="true" />
    );
  }

  if (error) {
    return (
      <p role="alert" className="rounded-md border border-border-error bg-bg-error-subtle px-4 py-3 text-body-sm text-fg-error">
        Unable to load the schedule. Try again.
      </p>
    );
  }

  if (!hasAnySlots) {
    return <ScheduleEmptyState onEditOpen={onEditOpen} />;
  }

  return (
    <ScheduleShell
      title="Working hours"
      description="Every day of the week, with open times listed underneath."
    >
      <ul className="divide-y divide-border-default">
        {days.map(({ day, slots }) => {
          const active = slots.length > 0;
          return (
            <li
              key={day}
              className={`grid grid-cols-1 gap-3 px-4 py-4 sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:items-start sm:gap-6 sm:px-6 ${
                active ? '' : 'bg-bg-secondary/40'
              }`}
            >
              <div className="min-w-0">
                <p className={`text-body-md font-medium ${active ? 'text-fg-primary' : 'text-fg-tertiary'}`}>
                  {day}
                </p>
                <p className="mt-0.5 text-body-sm tabular-nums text-fg-secondary">
                  {active ? `${slots.length} slot${slots.length === 1 ? '' : 's'}` : 'Closed'}
                </p>
              </div>
              <DayTimeLines slots={slots} />
            </li>
          );
        })}
      </ul>
    </ScheduleShell>
  );
};

TimeslotList.propTypes = {
  groupedSlots: PropTypes.object,
  onEditOpen: PropTypes.func,
  isLoading: PropTypes.bool,
  error: PropTypes.oneOfType([PropTypes.string, PropTypes.object]),
};

export default TimeslotList;
