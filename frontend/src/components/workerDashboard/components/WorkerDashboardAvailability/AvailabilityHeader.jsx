import React, { useCallback } from 'react';
import PropTypes from 'prop-types';
import { Calendar, List } from 'lucide-react';

const AvailabilityHeader = React.memo(function AvailabilityHeader({
  summary,
  viewMode,
  onViewModeChange,
}) {
  const handleCalendarClick = useCallback(() => onViewModeChange('calendar'), [onViewModeChange]);
  const handleListClick = useCallback(() => onViewModeChange('list'), [onViewModeChange]);

  const {
    totalSlots = 0,
    totalHours = 0,
    availableDays = 0,
    suburb = '',
    travelKm = null,
  } = summary || {};

  const rows = [
    ['Slots', <span key="slots" className="tabular-nums">{totalSlots}</span>],
    ['Hours / week', <span key="hours" className="tabular-nums">{totalHours}</span>],
    ['Days open', <span key="days" className="tabular-nums">{availableDays} of 7</span>],
    ['Location', suburb || 'Not set'],
    ['Travel radius', travelKm != null ? <span key="km" className="tabular-nums">{travelKm} km</span> : 'Not set'],
  ];

  return (
    <div className="flex flex-col gap-4">
      <section
        className="border-b border-border-default pb-5"
        aria-label="Availability summary"
      >
        <dl className="flex flex-wrap gap-x-8 gap-y-4">
          {rows.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-body-sm text-fg-secondary">{label}</dt>
              <dd
                className={`mt-1 max-w-[16rem] truncate text-body-md font-semibold text-fg-primary ${
                  label === 'Location' && !suburb ? 'text-fg-warning' : ''
                }`}
                title={label === 'Location' && suburb ? suburb : undefined}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="flex items-center justify-between gap-3">
        <p className="text-body-sm text-fg-secondary">Choose how to read your week.</p>
        <div
          className="inline-flex rounded-sm bg-bg-secondary p-1"
          role="tablist"
          aria-label="Schedule view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'calendar'}
            onClick={handleCalendarClick}
            className={`inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-sm px-3 text-body-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] ${
              viewMode === 'calendar'
                ? 'bg-bg-brand-subtle font-medium text-fg-brand'
                : 'text-fg-secondary hover:bg-bg-elevated'
            }`}
          >
            <Calendar className="size-4" aria-hidden="true" />
            Week
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'list'}
            onClick={handleListClick}
            className={`inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-sm px-3 text-body-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] ${
              viewMode === 'list'
                ? 'bg-bg-brand-subtle font-medium text-fg-brand'
                : 'text-fg-secondary hover:bg-bg-elevated'
            }`}
          >
            <List className="size-4" aria-hidden="true" />
            List
          </button>
        </div>
      </div>
    </div>
  );
});

AvailabilityHeader.propTypes = {
  summary: PropTypes.shape({
    totalSlots: PropTypes.number,
    totalHours: PropTypes.number,
    availableDays: PropTypes.number,
    suburb: PropTypes.string,
    travelKm: PropTypes.number,
  }),
  viewMode: PropTypes.string.isRequired,
  onViewModeChange: PropTypes.func.isRequired,
};

export default AvailabilityHeader;
