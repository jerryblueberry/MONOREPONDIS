import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import {
  DAYS_OF_WEEK,
  DAY_SHORT,
  DayTimeLines,
  ScheduleEmptyState,
  ScheduleShell,
} from './scheduleShared';

const WeeklyAvailabilityCalendar = ({
  groupedSlots = {},
  onEditOpen,
  isLoading = false,
  error = null,
}) => {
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
      description="One column per day. Times use 12-hour format."
    >
      <div className="overflow-x-auto">
        <ul className="grid min-w-[40rem] grid-cols-7 divide-x divide-border-default">
          {days.map(({ day, slots }) => {
            const active = slots.length > 0;
            return (
              <li
                key={day}
                className={`flex min-h-[8.5rem] flex-col ${
                  active ? 'bg-bg-primary' : 'bg-bg-secondary'
                }`}
              >
                <p
                  className={`border-b border-border-default px-3 py-2.5 text-center text-body-sm font-medium ${
                    active ? 'text-fg-brand' : 'text-fg-tertiary'
                  }`}
                >
                  <span className="sr-only">{day}</span>
                  <span aria-hidden="true">{DAY_SHORT[day]}</span>
                </p>
                <div className="flex flex-1 flex-col items-center justify-center px-3 py-4 text-center">
                  <DayTimeLines slots={slots} />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </ScheduleShell>
  );
};

WeeklyAvailabilityCalendar.propTypes = {
  groupedSlots: PropTypes.object,
  onEditOpen: PropTypes.func,
  isLoading: PropTypes.bool,
  error: PropTypes.oneOfType([PropTypes.string, PropTypes.object]),
};

export default WeeklyAvailabilityCalendar;
