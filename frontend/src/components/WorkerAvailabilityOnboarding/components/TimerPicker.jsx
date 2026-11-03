import React, { useCallback, useEffect, useId, useState } from 'react';
import PropTypes from 'prop-types';
import { formatTime } from '../utils/timeSlotUtils';
import { Input } from '../../ui/input/input';
import {
  SelectV2,
  SelectTriggerV2,
  SelectContentV2,
  SelectValue,
  SelectItem,
} from '../../ui/select/select';

const hourOptions = Array.from({ length: 12 }, (_, i) => i + 1);
const minuteOptions = Array.from({ length: 60 }, (_, i) => i);

function parseValue(timeValue) {
  if (!timeValue || typeof timeValue !== 'string') return { hours: 9, minutes: 0 };
  const parts = timeValue.split(':');
  if (parts.length !== 2) return { hours: 9, minutes: 0 };
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return { hours: 9, minutes: 0 };
  return { hours: h, minutes: m };
}

function toDisplayText(hours, minutes) {
  const displayHour = hours % 12 || 12;
  return `${String(displayHour).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function parseTypedTime(raw, currentIsPM) {
  const cleaned = String(raw || '').trim().toUpperCase();
  if (!cleaned) return null;

  const periodMatch = cleaned.match(/\s*(AM|PM)\s*$/);
  const period = periodMatch ? periodMatch[1] : null;
  const timePart = cleaned.replace(/\s*(AM|PM)\s*$/, '').trim();

  let hour;
  let minute;

  const colon = timePart.match(/^(\d{1,2}):(\d{1,2})$/);
  const digits = timePart.match(/^(\d{1,4})$/);

  if (colon) {
    hour = Number(colon[1]);
    minute = Number(colon[2]);
  } else if (digits) {
    const value = digits[1];
    if (value.length <= 2) {
      hour = Number(value);
      minute = 0;
    } else if (value.length === 3) {
      hour = Number(value.slice(0, 1));
      minute = Number(value.slice(1));
    } else {
      hour = Number(value.slice(0, 2));
      minute = Number(value.slice(2));
    }
  } else {
    return null;
  }

  if (isNaN(hour) || isNaN(minute) || hour < 1 || hour > 12 || minute < 0 || minute > 59) {
    return null;
  }

  const usePM = period ? period === 'PM' : currentIsPM;
  let hour24;
  if (usePM) hour24 = hour === 12 ? 12 : hour + 12;
  else hour24 = hour === 12 ? 0 : hour;

  return { hours: hour24, minutes: minute };
}

const TimerPicker = ({
  label,
  value,
  onChange,
  minTime,
  maxTime,
  disabled = false,
  onValidationChange,
}) => {
  const hourId = useId();
  const minuteId = useId();
  const textId = useId();
  const { hours, minutes } = parseValue(value);
  const isPM = hours >= 12;
  const displayHour = hours % 12 || 12;
  const [text, setText] = useState(() => toDisplayText(hours, minutes));

  useEffect(() => {
    setText(toDisplayText(hours, minutes));
  }, [hours, minutes]);

  const commit = useCallback((newHours, newMinutes, skipValidation = false) => {
    const h = Number(newHours);
    const m = Number(newMinutes);
    if (isNaN(h) || isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return false;

    const time24 = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

    if (minTime && time24 < minTime) {
      if (onValidationChange) onValidationChange(`Time must be after ${formatTime(minTime)}`);
      return false;
    }
    if (maxTime && time24 > maxTime) {
      if (onValidationChange) onValidationChange(`Time must be before ${formatTime(maxTime)}`);
      return false;
    }

    if (onValidationChange && !skipValidation) onValidationChange(null);
    onChange(time24);
    setText(toDisplayText(h, m));
    return true;
  }, [onChange, minTime, maxTime, onValidationChange]);

  const handleHourChange = useCallback((nextValue) => {
    const nextHour = Number(nextValue);
    const hour24 = isPM
      ? (nextHour === 12 ? 12 : nextHour + 12)
      : (nextHour === 12 ? 0 : nextHour);
    commit(hour24, minutes);
  }, [isPM, minutes, commit]);

  const handleMinuteChange = useCallback((nextValue) => {
    commit(hours, Number(nextValue));
  }, [hours, commit]);

  const handleAMPMToggle = useCallback((targetPeriod) => {
    if (disabled) return;
    const targetIsPM = targetPeriod === 'PM';
    if ((hours >= 12) === targetIsPM) return;

    const newHour = targetPeriod === 'AM'
      ? (displayHour === 12 ? 0 : displayHour)
      : (displayHour === 12 ? 12 : displayHour + 12);

    commit(newHour, minutes, true);
  }, [disabled, hours, displayHour, minutes, commit]);

  const handleTextChange = useCallback((event) => {
    setText(event.target.value);
  }, []);

  const handleTextBlur = useCallback(() => {
    const parsed = parseTypedTime(text, isPM);
    if (!parsed) {
      setText(toDisplayText(hours, minutes));
      if (onValidationChange) onValidationChange('Enter a time as HH:MM');
      return;
    }
    const ok = commit(parsed.hours, parsed.minutes);
    if (!ok) setText(toDisplayText(hours, minutes));
  }, [text, isPM, hours, minutes, commit, onValidationChange]);

  const handleTextKeyDown = useCallback((event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.blur();
    }
  }, []);

  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className="text-body-sm font-medium text-fg-primary">{label}</legend>

      {disabled ? (
        <p className="mt-3 text-body-sm text-fg-secondary">Select a start time first.</p>
      ) : null}

      <div className={`mt-3 flex flex-col gap-3 ${disabled ? 'pointer-events-none opacity-50' : ''}`}>
        <div className="flex items-stretch gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor={textId} className="sr-only">{label} time</label>
            <Input
              id={textId}
              value={text}
              disabled={disabled}
              inputMode="numeric"
              autoComplete="off"
              placeholder="HH:MM"
              aria-label={`${label} time`}
              className="w-full bg-bg-secondary tabular-nums focus-within:bg-bg-primary"
              onChange={handleTextChange}
              onBlur={handleTextBlur}
              onKeyDown={handleTextKeyDown}
            />
          </div>
          <div
            className="inline-flex shrink-0 rounded-sm border border-border-default bg-bg-secondary p-1"
            role="group"
            aria-label={`${label} period`}
          >
            {['AM', 'PM'].map((period) => {
              const selected = period === 'PM' ? isPM : !isPM;
              return (
                <button
                  key={period}
                  type="button"
                  aria-pressed={selected}
                  disabled={disabled}
                  onClick={() => handleAMPMToggle(period)}
                  className={[
                    'h-8 min-w-12 cursor-pointer rounded-sm px-3 text-body-sm font-medium',
                    'focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
                    'disabled:cursor-not-allowed',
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

        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label htmlFor={hourId} className="text-body-sm text-fg-secondary">Hour</label>
            <SelectV2
              value={String(displayHour)}
              onValueChange={handleHourChange}
              disabled={disabled}
            >
              <SelectTriggerV2
                id={hourId}
                size="md"
                aria-label={`${label} hour`}
                className="mt-1.5 cursor-pointer tabular-nums"
              >
                <SelectValue placeholder="Hour" />
              </SelectTriggerV2>
              <SelectContentV2>
                {hourOptions.map((hour) => (
                  <SelectItem key={hour} value={String(hour)}>
                    {hour}
                  </SelectItem>
                ))}
              </SelectContentV2>
            </SelectV2>
          </div>
          <div className="min-w-0">
            <label htmlFor={minuteId} className="text-body-sm text-fg-secondary">Minutes</label>
            <SelectV2
              value={String(minutes)}
              onValueChange={handleMinuteChange}
              disabled={disabled}
            >
              <SelectTriggerV2
                id={minuteId}
                size="md"
                aria-label={`${label} minutes`}
                className="mt-1.5 cursor-pointer tabular-nums"
              >
                <SelectValue placeholder="Minutes" />
              </SelectTriggerV2>
              <SelectContentV2>
                {minuteOptions.map((minute) => (
                  <SelectItem key={minute} value={String(minute)}>
                    {String(minute).padStart(2, '0')}
                  </SelectItem>
                ))}
              </SelectContentV2>
            </SelectV2>
          </div>
        </div>
      </div>
    </fieldset>
  );
};

TimerPicker.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  color: PropTypes.string,
  minTime: PropTypes.string,
  maxTime: PropTypes.string,
  icon: PropTypes.node,
  disabled: PropTypes.bool,
  compact: PropTypes.bool,
  onValidationChange: PropTypes.func,
};

export default React.memo(TimerPicker);
