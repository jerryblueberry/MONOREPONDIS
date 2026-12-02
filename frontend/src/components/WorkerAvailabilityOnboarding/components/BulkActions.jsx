import React, { useMemo, useCallback, useState } from 'react';
import PropTypes from 'prop-types';
import { wouldOverlap } from '../utils/timeSlotUtils';
import { Button } from '../../ui/button/button';
import { FormDialog } from '../../ui/dialog/FormDialog';

const BulkActions = ({ customTimeSlots, onBulkAction, disabled }) => {
  const [confirmOpen, setConfirmOpen] = useState(false);

  const slotStats = useMemo(() => {
    const slots = customTimeSlots || [];
    return {
      hasSlots: slots.length > 0,
      hasMondaySlots: slots.some((slot) => slot.dayOfWeek === 'Monday'),
      hasWeekendSlots: slots.some((slot) => slot.dayOfWeek === 'Saturday' || slot.dayOfWeek === 'Sunday'),
    };
  }, [customTimeSlots]);

  const handleCopyMondayToWeekdays = useCallback(() => {
    const mondaySlots = customTimeSlots?.filter((slot) => slot.dayOfWeek === 'Monday') || [];
    if (mondaySlots.length === 0) return;
    const weekdays = ['Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    const toAdd = [];
    mondaySlots.forEach((slot) => {
      weekdays.forEach((day) => {
        const candidate = { dayOfWeek: day, startTime: slot.startTime, endTime: slot.endTime };
        const already = (customTimeSlots || []).some(
          (existing) => existing.dayOfWeek === day
            && existing.startTime === slot.startTime
            && existing.endTime === slot.endTime,
        );
        if (!already && !wouldOverlap(candidate, [...(customTimeSlots || []), ...toAdd])) {
          toAdd.push(candidate);
        }
      });
    });
    if (toAdd.length > 0) onBulkAction(toAdd);
  }, [customTimeSlots, onBulkAction]);

  const handleClearWeekends = useCallback(() => {
    const weekendIndexes = (customTimeSlots || [])
      .map((slot, index) => ((slot.dayOfWeek === 'Saturday' || slot.dayOfWeek === 'Sunday') ? index : -1))
      .filter((index) => index >= 0)
      .sort((a, b) => b - a);
    weekendIndexes.forEach((index) => onBulkAction({ type: 'remove', index }));
  }, [customTimeSlots, onBulkAction]);

  const handleClearAll = useCallback(() => {
    const indexes = (customTimeSlots || [])
      .map((_, index) => index)
      .sort((a, b) => b - a);
    indexes.forEach((index) => onBulkAction({ type: 'remove', index }));
    setConfirmOpen(false);
  }, [customTimeSlots, onBulkAction]);

  if (!slotStats.hasSlots) return null;

  return (
    <>
      <div className="grid grid-cols-1 gap-2 min-[520px]:grid-cols-3">
        <Button
          type="button"
          variant="secondary"
          size="md"
          className="w-full cursor-pointer"
          disabled={disabled || !slotStats.hasMondaySlots}
          onClick={handleCopyMondayToWeekdays}
        >
          <span className="min-[520px]:hidden">Copy Mon</span>
          <span className="hidden min-[520px]:inline">Copy Mon to weekdays</span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="md"
          className="w-full cursor-pointer"
          disabled={disabled || !slotStats.hasWeekendSlots}
          onClick={handleClearWeekends}
        >
          Clear weekends
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="md"
          destructive
          className="w-full cursor-pointer"
          disabled={disabled}
          onClick={() => setConfirmOpen(true)}
        >
          Clear all
        </Button>
      </div>
      <FormDialog
        open={confirmOpen}
        onOpenChange={(next) => { if (!next) setConfirmOpen(false); }}
        onClose={() => setConfirmOpen(false)}
        title="Clear all availability?"
        description="This removes every time slot you have added on this step."
        footer={(
          <div className="grid grid-cols-2 gap-3 sm:ml-auto sm:flex">
            <Button type="button" variant="secondary" size="md" className="w-full cursor-pointer sm:w-auto" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button type="button" variant="primary" size="md" destructive className="w-full cursor-pointer sm:w-auto" onClick={handleClearAll}>
              Clear all
            </Button>
          </div>
        )}
      />
    </>
  );
};

BulkActions.propTypes = {
  customTimeSlots: PropTypes.array,
  onBulkAction: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
};

export default React.memo(BulkActions);
