import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import { daysOfWeek } from '../../../utils/constants';
import { DAY_SHORT } from '../utils/timeSlotUtils';

/** Shared day-header chrome — matches the large calendar column headers. */
export const weekDayHeaderCellClass =
  'flex flex-col items-center justify-center gap-1 bg-bg-secondary px-1 py-3 sm:gap-1.5 sm:px-2 sm:py-3.5';

/**
 * Neutral week strip — day + count only. Same header fill as the calendar below.
 */
const WeeklyOverview = ({ groupedSlots }) => {
  const availableCount = useMemo(
    () => daysOfWeek.filter((day) => (groupedSlots[day] || []).length > 0).length,
    [groupedSlots],
  );

  if (availableCount === 0) {
    return (
      <div className="rounded-sm border border-dashed border-border-default bg-bg-secondary px-4 py-8 text-center">
        <p className="text-body-md font-medium text-fg-primary">No availability added yet</p>
        <p className="mt-1 text-body-sm text-fg-secondary">Add a time slot to show when you can work.</p>
      </div>
    );
  }

  return (
    <div
      role="list"
      aria-label="Weekly slot counts"
      className="overflow-hidden rounded-sm border border-border-default bg-bg-primary"
    >
      <div className="grid grid-cols-7 divide-x divide-border-default border-b border-border-default bg-bg-secondary">
        {daysOfWeek.map((day) => {
          const count = (groupedSlots[day] || []).length;
          const active = count > 0;

          return (
            <div
              key={day}
              role="listitem"
              className={weekDayHeaderCellClass}
            >
              <p className="text-body-sm font-medium text-fg-primary">
                <span className="sm:hidden" aria-hidden="true">
                  {DAY_SHORT[day]?.charAt(0) || day.charAt(0)}
                </span>
                <span className="hidden sm:inline" aria-hidden="true">
                  {DAY_SHORT[day]}
                </span>
                <span className="sr-only">{day}</span>
              </p>
              <p
                className={[
                  'text-body-sm tabular-nums',
                  active ? 'font-medium text-fg-primary' : 'text-fg-tertiary',
                ].join(' ')}
              >
                {active ? (
                  <>
                    <span aria-hidden="true">{count}</span>
                    <span className="sr-only">
                      {count} slot{count === 1 ? '' : 's'}
                    </span>
                  </>
                ) : (
                  <span aria-label={`${day}: no slots`}>—</span>
                )}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

WeeklyOverview.propTypes = {
  groupedSlots: PropTypes.object.isRequired,
};

export default React.memo(WeeklyOverview);
