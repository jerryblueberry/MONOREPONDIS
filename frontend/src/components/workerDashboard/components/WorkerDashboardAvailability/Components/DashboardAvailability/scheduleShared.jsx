import PropTypes from 'prop-types';
import { Button } from '../../../../../ui/button/button';

export const DAYS_OF_WEEK = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export const DAY_SHORT = {
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
  Saturday: 'Sat',
  Sunday: 'Sun',
};

export const formatTime = (time24) => {
  if (!time24 || typeof time24 !== 'string' || !time24.includes(':')) return '';
  const [hourStr, minute] = time24.split(':');
  let hour = parseInt(hourStr, 10);
  if (Number.isNaN(hour)) return time24;
  const period = hour >= 12 ? 'pm' : 'am';
  hour = hour % 12 || 12;
  return `${hour}:${String(minute).padStart(2, '0')}${period}`;
};

export const formatTimeRange = (startTime, endTime) => {
  const start = formatTime(startTime);
  const end = formatTime(endTime);
  if (!start || !end) return '';
  return `${start} – ${end}`;
};

export function ScheduleEmptyState({ onEditOpen }) {
  return (
    <div className="rounded-md border border-dashed border-border-strong bg-bg-primary px-4 py-10 text-center sm:px-6">
      <p className="text-body-md font-medium text-fg-primary">No availability added yet</p>
      <p className="mt-1 text-body-sm text-fg-secondary">
        Add the days and times you can work so clients can book you.
      </p>
      {onEditOpen ? (
        <Button
          type="button"
          variant="primary"
          size="lg"
          className="mt-4 cursor-pointer"
          onClick={onEditOpen}
        >
          Add availability
        </Button>
      ) : null}
    </div>
  );
}

ScheduleEmptyState.propTypes = {
  onEditOpen: PropTypes.func,
};

export function ScheduleShell({ title, description, children }) {
  return (
    <section
      aria-label={title}
      className="overflow-hidden rounded-md border border-border-default bg-bg-primary"
    >
      <div className="border-b border-border-default px-4 py-4 sm:px-6">
        <h2 className="text-body-md font-medium text-fg-primary">{title}</h2>
        {description ? (
          <p className="mt-1 text-body-sm text-fg-secondary">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

ScheduleShell.propTypes = {
  title: PropTypes.string.isRequired,
  description: PropTypes.string,
  children: PropTypes.node,
};

export function DayTimeLines({ slots }) {
  if (!slots?.length) {
    return <p className="text-body-sm text-fg-tertiary">Off</p>;
  }

  return (
    <ul className="flex flex-col gap-1.5">
      {slots.map((slot) => (
        <li
          key={`${slot.startTime}-${slot.endTime}`}
          className="text-body-md tabular-nums text-fg-primary"
        >
          {formatTimeRange(slot.startTime, slot.endTime)}
        </li>
      ))}
    </ul>
  );
}

DayTimeLines.propTypes = {
  slots: PropTypes.array,
};
