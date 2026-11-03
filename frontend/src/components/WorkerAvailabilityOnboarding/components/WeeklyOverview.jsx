import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import { daysOfWeek } from '../../../utils/constants';
import { DAY_SHORT, formatTime, formatTimeRange } from '../utils/timeSlotUtils';

const WeeklyOverview = ({ groupedSlots }) => {
  const availableCount = useMemo(
    () => daysOfWeek.filter((day) => (groupedSlots[day] || []).length > 0).length,
    [groupedSlots],
  );

  if (availableCount === 0) {
    return (
      <div className="rounded-sm border border-dashed border-border-strong bg-bg-secondary px-4 py-8 text-center">
        <p className="text-body-md font-medium text-fg-primary">No availability added yet</p>
        <p className="mt-1 text-body-sm text-fg-secondary">Add a time slot to show when you can work.</p>
      </div>
    );
  }

  return (
    <div
      className="overflow-x-auto rounded-sm border border-border-strong bg-bg-primary"
      role="table"
      aria-label="Weekly availability overview"
    >
      <div className="grid min-w-[40rem] grid-cols-7 divide-x divide-border-default" role="row">
        {daysOfWeek.map((day) => {
          const slots = groupedSlots[day] || [];
          const active = slots.length > 0;
          const primary = slots[0];

          return (
            <div
              key={day}
              role="cell"
              className={[
                'flex min-h-[5.5rem] flex-col px-2.5 py-3',
                active ? 'bg-bg-brand-subtle' : 'bg-bg-primary',
              ].join(' ')}
            >
              <p
                className={[
                  'text-body-sm font-medium',
                  active ? 'text-fg-brand' : 'text-fg-tertiary',
                ].join(' ')}
              >
                {DAY_SHORT[day]}
              </p>
              {active ? (
                <div className="mt-2 flex min-w-0 flex-1 flex-col gap-1">
                  <p className="text-body-sm font-medium tabular-nums text-fg-primary">
                    {formatTime(primary.startTime)}
                  </p>
                  <p className="text-body-sm tabular-nums text-fg-secondary">
                    to {formatTime(primary.endTime)}
                  </p>
                  {slots.length > 1 ? (
                    <p className="mt-auto pt-1 text-body-sm text-fg-brand">
                      +{slots.length - 1} more
                    </p>
                  ) : null}
                </div>
              ) : (
                <p className="mt-2 text-body-sm text-fg-tertiary" aria-label={`${day} unavailable`}>
                  —
                </p>
              )}
              <span className="sr-only">
                {active ? `${day}: ${formatTimeRange(slots)}` : `${day}: no slots`}
              </span>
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
