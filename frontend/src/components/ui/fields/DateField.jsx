import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import PropTypes from 'prop-types';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { Input } from '../input/input';
import {
  SelectContentV2,
  SelectItem,
  SelectTriggerV2,
  SelectV2,
  SelectValue,
} from '../select/select';
import { maskDateInput } from '../../WorkerJobExperience/OnboardingJobExperience/jobDate';

const CALENDAR_MIN_WIDTH = 288;
const CALENDAR_EST_HEIGHT = 360;

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const startOfDay = (date) => {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
};

const sameDay = (a, b) => a && b && a.toDateString() === b.toDateString();

const toDate = (value) => {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : startOfDay(value);
  }
  if (typeof value?.toDate === 'function') {
    const converted = value.toDate();
    return Number.isNaN(converted.getTime()) ? null : startOfDay(converted);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : startOfDay(parsed);
};

const formatMasked = (value) => {
  const date = toDate(value);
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
  if (year < 1900) return { invalid: 'Enter a year from 1900 onwards' };
  return { date: startOfDay(date) };
};

function clampMonthView(date, minDate, maxDate) {
  let next = new Date(date.getFullYear(), date.getMonth(), 1);
  if (minDate) {
    const min = new Date(minDate.getFullYear(), minDate.getMonth(), 1);
    if (next < min) next = min;
  }
  if (maxDate) {
    const max = new Date(maxDate.getFullYear(), maxDate.getMonth(), 1);
    if (next > max) next = max;
  }
  return next;
}

function MonthCalendar({ value, minDate, maxDate, onPick, onSelectOpenChange }) {
  const ids = useId();
  const today = useMemo(() => startOfDay(new Date()), []);
  const [viewDate, setViewDate] = useState(() =>
    clampMonthView(value || today, minDate, maxDate),
  );

  useEffect(() => {
    setViewDate(clampMonthView(value || today, minDate, maxDate));
  }, [value, minDate, maxDate, today]);

  const month = viewDate.getMonth();
  const year = viewDate.getFullYear();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1)),
  ];

  const minYear = minDate ? minDate.getFullYear() : 1900;
  const maxYear = maxDate ? maxDate.getFullYear() : today.getFullYear() + 50;
  const years = useMemo(() => {
    const list = [];
    for (let y = maxYear; y >= minYear; y -= 1) list.push(y);
    return list;
  }, [minYear, maxYear]);

  const isMonthDisabled = (monthIndex, yearValue) => {
    const start = new Date(yearValue, monthIndex, 1);
    const end = new Date(yearValue, monthIndex + 1, 0);
    if (minDate && end < minDate) return true;
    if (maxDate && start > maxDate) return true;
    return false;
  };

  const setMonthYear = (nextMonth, nextYear) => {
    setViewDate(clampMonthView(new Date(nextYear, nextMonth, 1), minDate, maxDate));
  };

  const canPrev = !minDate || new Date(year, month - 1, 1) >= new Date(minDate.getFullYear(), minDate.getMonth(), 1);
  const canNext = !maxDate || new Date(year, month + 1, 1) <= new Date(maxDate.getFullYear(), maxDate.getMonth(), 1);

  return (
    <div className="p-3">
      <div className="mb-3 flex items-center gap-2">
        <button
          type="button"
          aria-label="Previous month"
          disabled={!canPrev}
          onClick={() => setMonthYear(month - 1, year)}
          className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-2">
          <div className="min-w-0">
            <label className="sr-only" htmlFor={`${ids}-month`}>Month</label>
            <SelectV2
              value={String(month)}
              onValueChange={(next) => setMonthYear(Number(next), year)}
              onOpenChange={onSelectOpenChange}
            >
              <SelectTriggerV2
                id={`${ids}-month`}
                size="md"
                aria-label="Month"
                className="cursor-pointer bg-bg-secondary hover:bg-bg-primary"
              >
                <SelectValue placeholder="Month" />
              </SelectTriggerV2>
              <SelectContentV2>
                {MONTH_NAMES.map((name, index) => (
                  <SelectItem
                    key={name}
                    value={String(index)}
                    disabled={isMonthDisabled(index, year)}
                  >
                    {name}
                  </SelectItem>
                ))}
              </SelectContentV2>
            </SelectV2>
          </div>

          <div className="min-w-0">
            <label className="sr-only" htmlFor={`${ids}-year`}>Year</label>
            <SelectV2
              value={String(year)}
              onValueChange={(nextYearValue) => {
                const nextYear = Number(nextYearValue);
                const nextMonth = isMonthDisabled(month, nextYear)
                  ? MONTH_NAMES.findIndex((_, index) => !isMonthDisabled(index, nextYear))
                  : month;
                setMonthYear(nextMonth >= 0 ? nextMonth : 0, nextYear);
              }}
              onOpenChange={onSelectOpenChange}
            >
              <SelectTriggerV2
                id={`${ids}-year`}
                size="md"
                aria-label="Year"
                className="cursor-pointer bg-bg-secondary tabular-nums hover:bg-bg-primary"
              >
                <SelectValue placeholder="Year" />
              </SelectTriggerV2>
              <SelectContentV2 className="max-h-64">
                {years.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContentV2>
            </SelectV2>
          </div>
        </div>

        <button
          type="button"
          aria-label="Next month"
          disabled={!canNext}
          onClick={() => setMonthYear(month + 1, year)}
          className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mb-1 grid grid-cols-7">
        {WEEKDAYS.map((day) => (
          <p key={day} className="py-1 text-center text-body-sm text-fg-tertiary">
            {day}
          </p>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1" role="grid" aria-label="Choose date">
        {days.map((day, index) => {
          if (!day) return <div key={`empty-${index}`} />;

          const disabled = Boolean(
            (minDate && day < minDate) || (maxDate && day > maxDate),
          );
          const selected = sameDay(day, value);
          const isToday = sameDay(day, today);

          return (
            <button
              key={day.toISOString()}
              type="button"
              role="gridcell"
              disabled={disabled}
              aria-disabled={disabled || undefined}
              aria-selected={selected || undefined}
              aria-label={day.toLocaleDateString('en-AU', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
              onClick={() => {
                if (!disabled) onPick(startOfDay(day));
              }}
              className={[
                'relative inline-flex h-10 w-full items-center justify-center text-body-sm tabular-nums',
                'focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
                disabled ? 'cursor-not-allowed' : 'cursor-pointer',
              ].join(' ')}
            >
              <span
                className={[
                  'inline-flex h-9 w-9 items-center justify-center rounded-sm',
                  disabled
                    ? 'bg-transparent text-fg-disabled line-through decoration-border-default opacity-40'
                    : selected
                      ? 'bg-bg-brand-solid font-medium text-fg-on-brand'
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
    </div>
  );
}

MonthCalendar.propTypes = {
  value: PropTypes.instanceOf(Date),
  minDate: PropTypes.instanceOf(Date),
  maxDate: PropTypes.instanceOf(Date),
  onPick: PropTypes.func.isRequired,
  onSelectOpenChange: PropTypes.func,
};

/**
 * Shared Tailwind date field: typed DD/MM/YYYY + calendar panel.
 * Compatible with Ant Design Form.Item via value/onChange (pass Date or dayjs).
 */
export function DateField({
  id: idProp,
  name,
  value,
  onChange,
  disabled = false,
  disableFuture = false,
  disablePast = false,
  minDate: minDateProp,
  maxDate: maxDateProp,
  error = false,
  placeholder = 'DD/MM/YYYY',
  /** Match sibling filter/form fields. Filter rows use md (h-10); stacked forms may pass lg. */
  size = 'md',
  className = '',
}) {
  const reactId = useId();
  const id = idProp || reactId;
  const rootRef = useRef(null);
  const panelRef = useRef(null);
  const dateValue = toDate(value);
  const [text, setText] = useState(() => formatMasked(dateValue));
  const [typing, setTyping] = useState(false);
  const [localError, setLocalError] = useState('');
  const [open, setOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState(null);
  const selectMenuOpenRef = useRef(false);

  const today = useMemo(() => startOfDay(new Date()), []);
  const minDate = useMemo(() => {
    if (minDateProp) return startOfDay(minDateProp);
    if (disablePast) return today;
    return new Date(1900, 0, 1);
  }, [minDateProp, disablePast, today]);
  const maxDate = useMemo(() => {
    if (maxDateProp) return startOfDay(maxDateProp);
    if (disableFuture) return today;
    return new Date(today.getFullYear() + 50, 11, 31);
  }, [maxDateProp, disableFuture, today]);

  useEffect(() => {
    if (!typing) setText(formatMasked(dateValue));
  }, [dateValue, typing]);

  useEffect(() => {
    if (!open) {
      setPanelStyle(null);
      return undefined;
    }

    const place = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const width = Math.min(
        Math.max(rect.width, CALENDAR_MIN_WIDTH),
        Math.max(CALENDAR_MIN_WIDTH, viewportWidth - 16),
      );
      let left = rect.left;
      if (left + width > viewportWidth - 8) left = Math.max(8, viewportWidth - width - 8);
      if (left < 8) left = 8;

      const spaceBelow = viewportHeight - rect.bottom - 8;
      const spaceAbove = rect.top - 8;
      const openUp = spaceBelow < CALENDAR_EST_HEIGHT && spaceAbove > spaceBelow;
      const top = openUp
        ? Math.max(8, rect.top - CALENDAR_EST_HEIGHT - 8)
        : Math.min(rect.bottom + 8, viewportHeight - 8);

      setPanelStyle({ top, left, width });
    };

    const onPointerDown = (event) => {
      if (selectMenuOpenRef.current) return;
      if (event.target.closest?.('[data-radix-select-content], [data-radix-popper-content-wrapper]')) {
        return;
      }
      const target = event.target;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !selectMenuOpenRef.current) setOpen(false);
    };

    place();
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  const emit = useCallback((next) => {
    onChange?.(next);
  }, [onChange]);

  const commit = useCallback((masked, { blurred = false } = {}) => {
    if (!masked) {
      setLocalError('');
      emit(null);
      return;
    }
    const digits = masked.replace(/\D/g, '');
    if (digits.length < 8) {
      setLocalError(blurred ? 'Enter the full date as DD/MM/YYYY' : '');
      emit(null);
      return;
    }
    const parsed = parseMaskedDate(masked);
    if (!parsed?.date || parsed.invalid) {
      setLocalError(parsed?.invalid || 'Enter a real date');
      emit(null);
      return;
    }
    if (parsed.date < minDate) {
      setLocalError(disablePast ? 'Date cannot be in the past' : 'Date is too early');
      emit(null);
      return;
    }
    if (parsed.date > maxDate) {
      setLocalError(disableFuture ? "Date can't be in the future" : 'Date is too far in the future');
      emit(null);
      return;
    }
    setLocalError('');
    emit(parsed.date);
  }, [emit, minDate, maxDate, disablePast, disableFuture]);

  const pickDate = (date) => {
    setText(formatMasked(date));
    setLocalError('');
    setTyping(false);
    emit(date);
    setOpen(false);
  };

  const showError = Boolean(error || localError);

  return (
    <div ref={rootRef} className={['relative min-w-0', className].filter(Boolean).join(' ')}>
      <Input
        id={id}
        name={name}
        size={size}
        value={text}
        disabled={disabled}
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        aria-invalid={showError || undefined}
        error={showError}
        className="w-full bg-bg-secondary tabular-nums focus-within:bg-bg-primary"
        onFocus={() => setTyping(true)}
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
            aria-label="Choose date"
            aria-expanded={open}
            aria-controls={`${id}-calendar`}
            disabled={disabled}
            onClick={() => setOpen((prev) => !prev)}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-tertiary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
          >
            <Calendar className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      />

      {localError ? (
        <p className="mt-1.5 text-body-sm text-fg-error" role="alert">{localError}</p>
      ) : null}

      {open && !disabled && panelStyle
        ? createPortal(
          <div
            ref={panelRef}
            id={`${id}-calendar`}
            role="dialog"
            aria-label="Choose date"
            style={{ top: panelStyle.top, left: panelStyle.left, width: panelStyle.width }}
            className="fixed z-[1200] rounded-md border border-border-default bg-bg-elevated shadow-[var(--shadow-md)]"
          >
            <MonthCalendar
              value={dateValue}
              minDate={minDate}
              maxDate={maxDate}
              onPick={pickDate}
              onSelectOpenChange={(next) => {
                selectMenuOpenRef.current = next;
              }}
            />
          </div>,
          document.body,
        )
        : null}
    </div>
  );
}

DateField.propTypes = {
  id: PropTypes.string,
  name: PropTypes.string,
  value: PropTypes.oneOfType([
    PropTypes.instanceOf(Date),
    PropTypes.string,
    PropTypes.object,
  ]),
  onChange: PropTypes.func,
  disabled: PropTypes.bool,
  disableFuture: PropTypes.bool,
  disablePast: PropTypes.bool,
  minDate: PropTypes.instanceOf(Date),
  maxDate: PropTypes.instanceOf(Date),
  error: PropTypes.bool,
  placeholder: PropTypes.string,
  size: PropTypes.oneOf(['sm', 'md', 'lg', 'xl', '2xl']),
  className: PropTypes.string,
};

export default DateField;
