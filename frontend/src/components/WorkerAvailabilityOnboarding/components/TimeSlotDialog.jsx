import React, { useState, useCallback, useEffect } from 'react';
import PropTypes from 'prop-types';
import { daysOfWeek } from '../../../utils/constants';
import { DAY_SHORT, formatTime, calculateDuration, wouldOverlap } from '../utils/timeSlotUtils';
import TimerPicker from './TimerPicker';
import { FormDrawer } from '../../ui/dialog';
import { Button } from '../../ui/button/button';
import { Checkbox } from '../../ui/checkbox/checkbox';

const dayClass = (selected) => [
  'inline-flex h-10 cursor-pointer items-center justify-center rounded-md text-body-sm font-medium',
  'focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
  selected
    ? 'bg-bg-brand-solid text-fg-on-brand'
    : 'border border-border-default bg-bg-primary text-fg-primary hover:border-border-strong hover:bg-bg-secondary-hover',
].join(' ');

/**
 * Add / edit availability slot — FormDrawer (full-screen mobile, right panel from sm+).
 * Same shell as time-off / cert editors for design consistency.
 */
const TimeSlotDialog = ({
  open,
  onClose,
  onSave,
  initialData,
  existingSlots,
  editingIndex,
}) => {
  const [selectedDay, setSelectedDay] = useState(daysOfWeek[0]);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [errors, setErrors] = useState({});
  const [selectedDays, setSelectedDays] = useState([]);
  const [applyToMultipleDays, setApplyToMultipleDays] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialData) {
      setSelectedDay(initialData.dayOfWeek);
      setStartTime(initialData.startTime);
      setEndTime(initialData.endTime);
      setApplyToMultipleDays(false);
      setSelectedDays([]);
    } else {
      setSelectedDay(daysOfWeek[0]);
      setStartTime('09:00');
      setEndTime('17:00');
      setApplyToMultipleDays(false);
      setSelectedDays([]);
    }
    setErrors({});
  }, [initialData, open]);

  const duration = calculateDuration(startTime, endTime);

  const validate = useCallback((day = selectedDay, excludeIdx = editingIndex) => {
    const newErrors = {};

    if (!startTime || !endTime) {
      newErrors.time = 'Both start and end times are required';
      return newErrors;
    }

    if (startTime >= endTime) {
      newErrors.time = 'End time must be after start time';
      return newErrors;
    }

    const timeRegex = /^([0-1][0-9]|2[0-3]):[0-5][0-9]$/;
    if (!timeRegex.test(startTime) || !timeRegex.test(endTime)) {
      newErrors.time = 'Invalid time format';
      return newErrors;
    }

    const testSlot = { dayOfWeek: day, startTime, endTime };
    if (wouldOverlap(testSlot, existingSlots, excludeIdx)) {
      newErrors.time = 'Overlaps with existing slot';
      return newErrors;
    }

    return newErrors;
  }, [startTime, endTime, selectedDay, existingSlots, editingIndex]);

  const handleDayToggle = useCallback((day) => {
    setSelectedDays((prev) => {
      if (prev.includes(day)) return prev.filter((item) => item !== day);
      return [...prev, day];
    });
  }, []);

  const handleClose = () => {
    onClose();
  };

  const handleSave = useCallback(() => {
    if (editingIndex !== null && editingIndex !== undefined) {
      const dayErrors = validate(selectedDay, editingIndex);
      if (Object.keys(dayErrors).length > 0) {
        setErrors(dayErrors);
        return;
      }
      onSave({ dayOfWeek: selectedDay, startTime, endTime });
      onClose();
      return;
    }

    const baseSlot = { startTime, endTime };
    const daysToApply = applyToMultipleDays && selectedDays.length > 0
      ? [selectedDay, ...selectedDays]
      : [selectedDay];

    const slotsToSave = [];
    const skippedDays = [];

    daysToApply.forEach((day) => {
      const dayErrors = validate(day, null);
      if (Object.keys(dayErrors).length === 0) {
        slotsToSave.push({ ...baseSlot, dayOfWeek: day });
      } else {
        skippedDays.push(day);
      }
    });

    if (slotsToSave.length === 0) {
      setErrors({ time: 'Cannot save: overlaps detected or invalid times' });
      return;
    }

    slotsToSave.forEach((slot) => {
      onSave(slot);
    });

    if (skippedDays.length > 0) {
      setErrors({
        time: `Skipped ${skippedDays.length} day(s) due to overlaps: ${skippedDays.map((day) => DAY_SHORT[day]).join(', ')}`,
      });
    } else {
      setErrors({});
      onClose();
    }
  }, [validate, onSave, selectedDay, startTime, endTime, applyToMultipleDays, selectedDays, editingIndex, onClose]);

  const skipped = Boolean(errors.time && errors.time.includes('Skipped'));
  const summary = duration
    ? `${DAY_SHORT[selectedDay]} · ${formatTime(startTime)} – ${formatTime(endTime)} · ${duration}`
    : 'Choose an end time after the start time';

  return (
    <FormDrawer
      open={open}
      onOpenChange={(next) => {
        if (!next) handleClose();
      }}
      onClose={handleClose}
      size="default"
      title={initialData ? 'Edit time slot' : 'Add time slot'}
      description="Choose a day and the hours you can work."
      footer={(
        <div className="flex w-full flex-col gap-3">
          <p className="text-body-sm text-fg-secondary">{summary}</p>
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full cursor-pointer sm:w-auto"
              onClick={handleClose}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full cursor-pointer sm:w-auto"
              onClick={handleSave}
              disabled={!duration}
            >
              {initialData ? 'Update slot' : 'Add slot'}
            </Button>
          </div>
        </div>
      )}
    >
      <div className="flex flex-col gap-6">
        <div>
          <p id="slot-day-label" className="text-body-sm font-medium text-fg-primary">Day</p>
          <div
            role="group"
            aria-labelledby="slot-day-label"
            className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-7"
          >
            {daysOfWeek.map((day) => (
              <button
                key={day}
                type="button"
                aria-pressed={selectedDay === day}
                onClick={() => setSelectedDay(day)}
                className={dayClass(selectedDay === day)}
              >
                {DAY_SHORT[day]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-6 border-t border-border-default pt-6">
          <div className="min-w-0">
            <TimerPicker
              label="Start time"
              value={startTime}
              onChange={(time) => {
                setStartTime(time);
                if (endTime && time >= endTime) {
                  setErrors({ time: 'Start time must be before end time' });
                  const [startH, startM] = time.split(':').map(Number);
                  const adjustedEnd = `${String(startH).padStart(2, '0')}:${String(Math.min(startM + 30, 59)).padStart(2, '0')}`;
                  if (adjustedEnd <= '23:59') setEndTime(adjustedEnd);
                } else {
                  setErrors({});
                }
              }}
              onValidationChange={(error) => {
                setErrors((prev) => {
                  if (error) return { ...prev, startTime: error };
                  const next = { ...prev };
                  delete next.startTime;
                  return next;
                });
              }}
              maxTime={endTime || undefined}
            />
            {errors.startTime ? <p className="mt-2 text-body-sm text-fg-error">{errors.startTime}</p> : null}
          </div>
          <div className="min-w-0">
            <TimerPicker
              label="End time"
              value={endTime || '17:00'}
              onChange={(time) => {
                setEndTime(time);
                if (startTime && time <= startTime) {
                  setErrors({ time: 'End time must be after start time' });
                } else {
                  setErrors((prev) => {
                    const next = { ...prev };
                    delete next.time;
                    return next;
                  });
                }
              }}
              onValidationChange={(error) => {
                setErrors((prev) => {
                  if (error) return { ...prev, endTime: error };
                  const next = { ...prev };
                  delete next.endTime;
                  return next;
                });
              }}
              minTime={startTime || undefined}
              disabled={!startTime}
            />
            {errors.endTime ? <p className="mt-2 text-body-sm text-fg-error">{errors.endTime}</p> : null}
          </div>
        </div>

        {errors.time ? (
          <p
            role="alert"
            className={skipped
              ? 'rounded-md bg-bg-warning-subtle px-3 py-2 text-body-sm text-fg-warning'
              : 'text-body-sm text-fg-error'}
          >
            {errors.time}
          </p>
        ) : null}

        {!initialData ? (
          <div className="border-t border-border-default pt-6">
            <Checkbox
              size="lg"
              checked={applyToMultipleDays}
              onCheckedChange={(checked) => {
                const next = Boolean(checked);
                setApplyToMultipleDays(next);
                if (!next) setSelectedDays([]);
              }}
              className="cursor-pointer"
              label="Apply to other days"
            />
            <p className="mt-1 pl-9 text-body-sm text-fg-secondary">
              {applyToMultipleDays
                ? `${selectedDays.length} additional day${selectedDays.length === 1 ? '' : 's'} selected`
                : 'Use this same time on more days'}
            </p>
            {applyToMultipleDays ? (
              <div className="mt-4 pl-9">
                <div role="group" aria-label="Additional days" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {daysOfWeek.filter((day) => day !== selectedDay).map((day) => (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={selectedDays.includes(day)}
                      onClick={() => handleDayToggle(day)}
                      className={dayClass(selectedDays.includes(day))}
                    >
                      {DAY_SHORT[day]}
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-body-sm text-fg-secondary">
                  Days that overlap an existing slot are skipped.
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </FormDrawer>
  );
};

TimeSlotDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  initialData: PropTypes.object,
  existingSlots: PropTypes.array,
  editingIndex: PropTypes.number,
};

export default React.memo(TimeSlotDialog);
