import React, { useMemo } from 'react';
import PropTypes from 'prop-types';

const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const AvailabilityStatCardsWorker = React.memo(function AvailabilityStatCardsWorker({
  totalSlots = 0,
  totalHours = 0,
  availableDays = [],
  customTimeSlots = [],
  isLoading = false,
}) {
  const stats = useMemo(() => {
    const coveragePercentage = availableDays?.length > 0
      ? Math.round((availableDays.length / DAYS_OF_WEEK.length) * 100)
      : 0;
    const avgHoursPerDay = availableDays?.length > 0
      ? Math.round((totalHours / availableDays.length) * 10) / 10
      : 0;

    let mostAvailableDay = null;
    let maxSlots = 0;
    customTimeSlots.forEach((slot) => {
      if (!slot?.dayOfWeek) return;
      const count = customTimeSlots.filter((item) => item?.dayOfWeek === slot.dayOfWeek).length;
      if (count > maxSlots) {
        maxSlots = count;
        mostAvailableDay = slot.dayOfWeek;
      }
    });

    return { coveragePercentage, avgHoursPerDay, mostAvailableDay };
  }, [totalHours, availableDays, customTimeSlots]);

  if (isLoading) {
    return <div className="h-24 animate-pulse rounded-sm border border-border-default bg-bg-elevated" aria-hidden="true" />;
  }

  const rows = [
    ['Slots', String(totalSlots)],
    ['Hours', `${totalHours}h`],
    ['Days', `${availableDays.length} of 7`],
    ['Coverage', `${stats.coveragePercentage}%`],
    ['Average a day', stats.avgHoursPerDay > 0 ? `${stats.avgHoursPerDay}h` : 'Not set'],
    ['Busiest day', stats.mostAvailableDay || 'Not set'],
  ];

  return (
    <section className="rounded-sm border border-border-default bg-bg-elevated p-5" aria-label="Availability summary">
      <h2 className="text-body-md font-medium text-fg-primary">Summary</h2>
      <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-1 gap-1 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:items-baseline sm:gap-4">
            <dt className="text-body-sm text-fg-secondary">{label}</dt>
            <dd className="text-body-md tabular-nums text-fg-primary">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
});

AvailabilityStatCardsWorker.propTypes = {
  totalSlots: PropTypes.number,
  totalHours: PropTypes.number,
  availableDays: PropTypes.array,
  customTimeSlots: PropTypes.array,
  isLoading: PropTypes.bool,
};

export default AvailabilityStatCardsWorker;
