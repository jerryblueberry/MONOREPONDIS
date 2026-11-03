import { useId } from 'react';
import PropTypes from 'prop-types';
import {
  SelectContentV2,
  SelectItem,
  SelectTriggerV2,
  SelectV2,
  SelectValue,
} from '../select/select';

const HOURS_12 = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5); // 00, 05, … 55 — clean 5-min steps

function parse24(value) {
  if (!value || typeof value !== 'string') return null;
  const match = value.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    Number.isNaN(hours)
    || Number.isNaN(minutes)
    || hours < 0
    || hours > 23
    || minutes < 0
    || minutes > 59
  ) {
    return null;
  }
  return { hours, minutes };
}

function to24String(hours, minutes) {
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function snapMinute(minutes) {
  const snapped = Math.round(minutes / 5) * 5;
  return snapped === 60 ? 55 : snapped;
}

/**
 * 12-hour time field with hour, minute, and AM/PM — same Input/Select chrome as other Paubha fields.
 * Value is always 24h `HH:mm` for APIs; UI shows 12-hour + AM/PM.
 */
export function TimeField({
  id,
  label,
  value = '',
  onChange,
  disabled = false,
  error = false,
  helperText = '',
  className = '',
}) {
  const autoId = useId();
  const hourId = `${id || autoId}-hour`;
  const minuteId = `${id || autoId}-minute`;
  const parsed = parse24(value) || { hours: 9, minutes: 0 };
  const isPM = parsed.hours >= 12;
  const displayHour = parsed.hours % 12 || 12;
  const displayMinute = snapMinute(parsed.minutes);

  const emit = (hours24, minutes) => {
    onChange?.(to24String(hours24, minutes));
  };

  const setHour12 = (nextHour12) => {
    const h = Number(nextHour12);
    const hours24 = isPM ? (h === 12 ? 12 : h + 12) : (h === 12 ? 0 : h);
    emit(hours24, displayMinute);
  };

  const setMinute = (nextMinute) => {
    emit(parsed.hours, Number(nextMinute));
  };

  const setPeriod = (period) => {
    const wantPM = period === 'PM';
    if (wantPM === isPM) return;
    const hours24 = wantPM
      ? (displayHour === 12 ? 12 : displayHour + 12)
      : (displayHour === 12 ? 0 : displayHour);
    emit(hours24, displayMinute);
  };

  return (
    <div className={['flex min-w-0 flex-col gap-1.5', className].filter(Boolean).join(' ')}>
      {label ? (
        <p className="text-body-sm font-medium text-fg-primary">{label}</p>
      ) : null}
      <div className="flex flex-wrap items-stretch gap-2">
        <div className="min-w-0 flex-1 basis-[4.5rem]">
          <label htmlFor={hourId} className="sr-only">
            Hour
          </label>
          <SelectV2
            value={String(displayHour)}
            onValueChange={setHour12}
            disabled={disabled}
          >
            <SelectTriggerV2
              id={hourId}
              size="lg"
              aria-invalid={error || undefined}
              className={[
                'w-full cursor-pointer bg-bg-secondary tabular-nums',
                error ? 'border-border-error' : '',
              ].join(' ')}
            >
              <SelectValue placeholder="Hour" />
            </SelectTriggerV2>
            <SelectContentV2>
              {HOURS_12.map((hour) => (
                <SelectItem key={hour} value={String(hour)}>
                  {hour}
                </SelectItem>
              ))}
            </SelectContentV2>
          </SelectV2>
        </div>

        <div className="min-w-0 flex-1 basis-[4.5rem]">
          <label htmlFor={minuteId} className="sr-only">
            Minute
          </label>
          <SelectV2
            value={String(displayMinute)}
            onValueChange={setMinute}
            disabled={disabled}
          >
            <SelectTriggerV2
              id={minuteId}
              size="lg"
              aria-invalid={error || undefined}
              className={[
                'w-full cursor-pointer bg-bg-secondary tabular-nums',
                error ? 'border-border-error' : '',
              ].join(' ')}
            >
              <SelectValue placeholder="Min" />
            </SelectTriggerV2>
            <SelectContentV2>
              {MINUTES.map((minute) => (
                <SelectItem key={minute} value={String(minute)}>
                  {String(minute).padStart(2, '0')}
                </SelectItem>
              ))}
            </SelectContentV2>
          </SelectV2>
        </div>

        <div
          className="inline-flex shrink-0 rounded-sm border border-border-default bg-bg-secondary p-0.5"
          role="group"
          aria-label="AM or PM"
        >
          {['AM', 'PM'].map((period) => {
            const selected = period === 'PM' ? isPM : !isPM;
            return (
              <button
                key={period}
                type="button"
                aria-pressed={selected}
                disabled={disabled}
                onClick={() => setPeriod(period)}
                className={[
                  'h-11 min-w-11 cursor-pointer rounded-sm px-3 text-body-sm font-medium',
                  'focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
                  'disabled:cursor-not-allowed disabled:text-fg-disabled',
                  selected
                    ? 'bg-bg-brand-solid text-fg-on-brand'
                    : 'text-fg-secondary hover:bg-bg-secondary-hover',
                ].join(' ')}
              >
                {period}
              </button>
            );
          })}
        </div>
      </div>
      {helperText ? (
        <p
          className={`text-body-sm ${error ? 'text-fg-error' : 'text-fg-secondary'}`}
          role={error ? 'alert' : undefined}
        >
          {helperText}
        </p>
      ) : null}
    </div>
  );
}

TimeField.propTypes = {
  id: PropTypes.string,
  label: PropTypes.string,
  value: PropTypes.string,
  onChange: PropTypes.func,
  disabled: PropTypes.bool,
  error: PropTypes.bool,
  helperText: PropTypes.string,
  className: PropTypes.string,
};

export default TimeField;
