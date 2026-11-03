import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { Input } from '../../ui/input/input';
import { maskDateInput } from '../../WorkerJobExperience/OnboardingJobExperience/jobDate';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const getDateBounds = () => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const currentYear = today.getFullYear();
  const maxYear = today.getMonth() >= 10 ? currentYear + 1 : currentYear;
  return { minDate: today, maxDate: new Date(maxYear, 11, 31) };
};

const formatDateToISO = (date) => {
  if (!date) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const parseISODate = (isoString) => {
  if (!isoString) return null;
  const date = new Date(`${isoString}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatDisplayDate = (date) => {
  if (!date) return '';
  return date.toLocaleDateString('en-AU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const isoToMasked = (iso) => {
  const date = parseISODate(iso);
  if (!date) return '';
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
};

const parseMaskedDate = (input) => {
  const match = String(input || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return { invalid: 'Enter a real date' };
  }
  return { date };
};

const sameDay = (a, b) => a && b && a.toDateString() === b.toDateString();
const startOfDay = (date) => {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
};

function RangeCalendar({
  startDate,
  endDate,
  minDate,
  maxDate,
  activeField,
  onPick,
}) {
  const [viewDate, setViewDate] = useState(() => startDate || endDate || minDate || new Date());
  const today = useMemo(() => startOfDay(new Date()), []);

  useEffect(() => {
    const focus = activeField === 'end' ? (endDate || startDate) : (startDate || endDate);
    if (focus) setViewDate(focus);
  }, [activeField, startDate, endDate]);

  const month = viewDate.getMonth();
  const year = viewDate.getFullYear();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1)),
  ];

  const canPrev = new Date(year, month - 1, 1) >= new Date(minDate.getFullYear(), minDate.getMonth(), 1);
  const canNext = new Date(year, month + 1, 1) <= new Date(maxDate.getFullYear(), maxDate.getMonth(), 1);

  const rangeStart = startDate && endDate && startDate <= endDate ? startDate : startDate;
  const rangeEnd = startDate && endDate && startDate <= endDate ? endDate : endDate;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Previous month"
          disabled={!canPrev}
          onClick={() => setViewDate(new Date(year, month - 1, 1))}
          className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <p className="text-body-sm font-medium text-fg-primary">
          {MONTH_NAMES[month]} {year}
        </p>
        <button
          type="button"
          aria-label="Next month"
          disabled={!canNext}
          onClick={() => setViewDate(new Date(year, month + 1, 1))}
          className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mb-1 grid grid-cols-7 gap-0">
        {WEEKDAYS.map((day) => (
          <p key={day} className="py-1 text-center text-body-sm text-fg-tertiary">
            {day}
          </p>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1" role="grid" aria-label="Time off dates">
        {days.map((day, index) => {
          if (!day) return <div key={`empty-${index}`} />;

          const disabled = day < minDate || day > maxDate;
          const isStart = sameDay(day, rangeStart);
          const isEnd = sameDay(day, rangeEnd);
          const inRange = Boolean(
            rangeStart
            && rangeEnd
            && day >= rangeStart
            && day <= rangeEnd
            && !isStart
            && !isEnd,
          );
          const isToday = sameDay(day, today);
          const isEdge = isStart || isEnd;
          const isSingle = isStart && isEnd;

          return (
            <button
              key={day.toISOString()}
              type="button"
              role="gridcell"
              disabled={disabled}
              aria-disabled={disabled || undefined}
              aria-selected={disabled ? undefined : (isEdge || inRange)}
              aria-label={formatDisplayDate(day)}
              onClick={() => {
                if (!disabled) onPick(day);
              }}
              className={[
                'relative inline-flex h-10 w-full items-center justify-center text-body-sm tabular-nums',
                'focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
                disabled ? 'cursor-not-allowed' : 'cursor-pointer',
                !disabled && inRange ? 'bg-bg-brand-subtle text-fg-brand' : '',
                !disabled && isStart && rangeEnd && !isSingle ? 'rounded-l-sm bg-bg-brand-subtle' : '',
                !disabled && isEnd && rangeStart && !isSingle ? 'rounded-r-sm bg-bg-brand-subtle' : '',
              ].join(' ')}
            >
              <span
                className={[
                  'inline-flex h-9 w-9 items-center justify-center rounded-sm',
                  disabled
                    ? 'bg-transparent text-fg-disabled line-through decoration-border-default opacity-40'
                    : isEdge
                      ? 'bg-bg-brand-solid font-medium text-fg-on-brand'
                      : inRange
                        ? 'font-medium text-fg-brand'
                        : isToday
                          ? 'bg-bg-secondary font-medium text-fg-primary'
                          : 'text-fg-primary hover:bg-bg-secondary-hover',
                ].join(' ')}
              >
                {day.getDate()}
              </span>
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-body-sm text-fg-secondary">
        {activeField === 'end'
          ? 'Choose the last day of your time off'
          : startDate && !endDate
            ? 'Now choose the end date, or click the same day for one day off'
            : 'Choose a start date, then an end date for multiple days'}
      </p>
    </div>
  );
}

RangeCalendar.propTypes = {
  startDate: PropTypes.instanceOf(Date),
  endDate: PropTypes.instanceOf(Date),
  minDate: PropTypes.instanceOf(Date).isRequired,
  maxDate: PropTypes.instanceOf(Date).isRequired,
  activeField: PropTypes.oneOf(['start', 'end']).isRequired,
  onPick: PropTypes.func.isRequired,
};

function HolidayDateField({
  id,
  label,
  required = false,
  value,
  active,
  onActivate,
  onDateSelect,
  onClear,
  minDate,
  maxDate,
  disabled = false,
}) {
  const [text, setText] = useState(() => isoToMasked(value));
  const [typing, setTyping] = useState(false);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!typing) setText(isoToMasked(value));
  }, [value, typing]);

  const commit = useCallback((masked, { blurred = false } = {}) => {
    if (!masked) {
      setLocalError('');
      onClear();
      return;
    }
    const digits = masked.replace(/\D/g, '');
    if (digits.length < 8) {
      setLocalError(blurred ? 'Enter the full date as DD/MM/YYYY' : '');
      return;
    }
    const parsed = parseMaskedDate(masked);
    if (!parsed?.date || parsed.invalid) {
      setLocalError(parsed?.invalid || 'Enter a real date');
      return;
    }
    if (parsed.date < minDate) {
      setLocalError('Date cannot be in the past');
      return;
    }
    if (parsed.date > maxDate) {
      setLocalError('Date is too far in the future');
      return;
    }
    setLocalError('');
    onDateSelect(parsed.date);
  }, [minDate, maxDate, onClear, onDateSelect]);

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="text-body-sm font-medium text-fg-primary">
        {label}
        {required ? <span className="text-fg-error" aria-hidden="true"> *</span> : null}
      </label>
      <Input
        id={id}
        value={text}
        disabled={disabled}
        inputMode="numeric"
        autoComplete="off"
        placeholder="DD/MM/YYYY"
        aria-invalid={Boolean(localError) || undefined}
        error={Boolean(localError)}
        className={[
          'mt-1.5 w-full tabular-nums',
          active ? 'border-border-brand bg-bg-primary' : 'bg-bg-secondary focus-within:bg-bg-primary',
        ].join(' ')}
        onFocus={() => {
          onActivate();
          setTyping(true);
        }}
        onChange={(event) => {
          const raw = event.target.value;
          const caret = event.target.selectionStart ?? raw.length;
          const next = maskDateInput(raw);
          const nextCaret = maskDateInput(raw.slice(0, caret)).length;
          setText(next);
          setTyping(true);
          setLocalError('');
          commit(next);
          requestAnimationFrame(() => {
            const node = event.target;
            if (!node || document.activeElement !== node) return;
            node.setSelectionRange(nextCaret, nextCaret);
          });
        }}
        onBlur={() => {
          commit(text, { blurred: true });
          setTyping(false);
        }}
        trailingAddon={(
          <button
            type="button"
            aria-label={`Choose ${label.toLowerCase()}`}
            disabled={disabled}
            onClick={onActivate}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
          >
            <Calendar className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      />
      {localError ? (
        <p className="mt-1.5 text-body-sm text-fg-error" role="alert">{localError}</p>
      ) : null}
    </div>
  );
}

HolidayDateField.propTypes = {
  id: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
  required: PropTypes.bool,
  value: PropTypes.string,
  active: PropTypes.bool,
  onActivate: PropTypes.func.isRequired,
  onDateSelect: PropTypes.func.isRequired,
  onClear: PropTypes.func.isRequired,
  minDate: PropTypes.instanceOf(Date).isRequired,
  maxDate: PropTypes.instanceOf(Date).isRequired,
  disabled: PropTypes.bool,
};

const UpcomingHolidayDatePicker = ({
  newHoliday,
  setNewHoliday,
  editingHoliday,
  setHolidayError,
  dateOverlapWarning,
  setDateOverlapWarning,
  checkDateOverlap,
}) => {
  const startId = useId();
  const endId = useId();
  const [activeField, setActiveField] = useState('start');
  const { minDate, maxDate } = useMemo(() => getDateBounds(), []);
  const startDate = parseISODate(newHoliday.startDate);
  const endDate = parseISODate(newHoliday.endDate);
  const endMinDate = startDate || minDate;

  const applyRange = useCallback((nextStart, nextEnd) => {
    const startIso = nextStart ? formatDateToISO(nextStart) : '';
    const endIso = nextEnd ? formatDateToISO(nextEnd) : '';
    setNewHoliday({ ...newHoliday, startDate: startIso, endDate: endIso });
    setHolidayError('');
    if (startIso && endIso) {
      const hasOverlap = checkDateOverlap(startIso, endIso, editingHoliday?._id);
      setDateOverlapWarning(hasOverlap ? 'This date range overlaps with an existing holiday' : '');
    } else {
      setDateOverlapWarning('');
    }
  }, [newHoliday, setNewHoliday, setHolidayError, checkDateOverlap, editingHoliday, setDateOverlapWarning]);

  const handleStartSelect = useCallback((date) => {
    if (endDate && date > endDate) applyRange(date, null);
    else applyRange(date, endDate);
    setActiveField('end');
  }, [endDate, applyRange]);

  const handleEndSelect = useCallback((date) => {
    if (!startDate) {
      applyRange(date, null);
      setActiveField('end');
      return;
    }
    if (date < startDate) {
      applyRange(date, startDate);
      setActiveField('end');
      return;
    }
    applyRange(startDate, date);
  }, [startDate, applyRange]);

  const handleClearStart = useCallback(() => {
    applyRange(null, null);
    setActiveField('start');
  }, [applyRange]);

  const handleClearEnd = useCallback(() => {
    applyRange(startDate, null);
    setActiveField('end');
  }, [applyRange, startDate]);

  const handleCalendarPick = useCallback((date) => {
    if (activeField === 'end' && startDate) {
      handleEndSelect(date);
      return;
    }
    if (!startDate || (startDate && endDate)) {
      applyRange(date, null);
      setActiveField('end');
      return;
    }
    if (date < startDate) {
      applyRange(date, null);
      setActiveField('end');
      return;
    }
    applyRange(startDate, date);
  }, [activeField, startDate, endDate, handleEndSelect, applyRange]);

  const duration = startDate && endDate
    ? Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24)) + 1
    : null;

  return (
    <div className="flex flex-col gap-4 border-t border-border-default pt-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <HolidayDateField
          id={startId}
          label="Start date"
          required
          value={newHoliday.startDate}
          active={activeField === 'start'}
          onActivate={() => setActiveField('start')}
          onDateSelect={handleStartSelect}
          onClear={handleClearStart}
          minDate={minDate}
          maxDate={maxDate}
        />
        <HolidayDateField
          id={endId}
          label="End date"
          required
          value={newHoliday.endDate}
          active={activeField === 'end'}
          onActivate={() => setActiveField('end')}
          onDateSelect={handleEndSelect}
          onClear={handleClearEnd}
          minDate={endMinDate}
          maxDate={maxDate}
        />
      </div>

      <div className="rounded-md border border-border-default bg-bg-secondary p-3 sm:p-4">
        <RangeCalendar
          startDate={startDate}
          endDate={endDate}
          minDate={minDate}
          maxDate={maxDate}
          activeField={activeField}
          onPick={handleCalendarPick}
        />
      </div>

      {duration ? (
        <p className="text-body-sm text-fg-secondary" aria-live="polite">
          <span className="font-medium tabular-nums text-fg-primary">
            {duration} day{duration === 1 ? '' : 's'}
          </span>
          {' · '}
          {formatDisplayDate(startDate)}
          {' – '}
          {formatDisplayDate(endDate)}
        </p>
      ) : startDate ? (
        <p className="text-body-sm text-fg-secondary" aria-live="polite">
          Starts {formatDisplayDate(startDate)}. Choose an end date for more than one day.
        </p>
      ) : null}

      {dateOverlapWarning ? (
        <p
          role="status"
          className="rounded-md bg-bg-warning-subtle px-3 py-2 text-body-sm text-fg-warning"
        >
          {dateOverlapWarning}
        </p>
      ) : null}
    </div>
  );
};

UpcomingHolidayDatePicker.propTypes = {
  newHoliday: PropTypes.object.isRequired,
  setNewHoliday: PropTypes.func.isRequired,
  editingHoliday: PropTypes.object,
  setHolidayError: PropTypes.func.isRequired,
  dateOverlapWarning: PropTypes.string,
  setDateOverlapWarning: PropTypes.func.isRequired,
  checkDateOverlap: PropTypes.func.isRequired,
};

export default React.memo(UpcomingHolidayDatePicker);
