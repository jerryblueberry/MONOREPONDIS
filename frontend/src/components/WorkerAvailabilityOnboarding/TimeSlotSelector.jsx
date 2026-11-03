import React, { useState, useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import { Plus } from 'lucide-react';
import { daysOfWeek } from '../../utils/constants';
import TimeSlotDialog from './components/TimeSlotDialog';
import WeeklyOverview from './components/WeeklyOverview';
import TimeSlotChip from './components/TimeSlotChip';
import BulkActions from './components/BulkActions';
import { Button } from '../ui/button/button';
import { Badge } from '../ui/badge/badge';

const TimeSlotSelector = ({
  customTimeSlots = [],
  onAddSlot,
  onEditSlot,
  onRemoveSlot,
  disabled = false,
  error = null,
}) => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState(null);
  const [editingIndex, setEditingIndex] = useState(null);

  const groupedSlots = useMemo(() => {
    const groups = {};
    customTimeSlots?.forEach((slot, idx) => {
      if (!groups[slot.dayOfWeek]) groups[slot.dayOfWeek] = [];
      groups[slot.dayOfWeek].push({ ...slot, index: idx });
    });
    Object.keys(groups).forEach((day) => {
      groups[day].sort((a, b) => a.startTime.localeCompare(b.startTime));
    });
    return groups;
  }, [customTimeSlots]);

  const totalSlots = customTimeSlots?.length || 0;
  const activeDays = Object.keys(groupedSlots).length;

  const handleAddSlot = useCallback(() => {
    setEditingSlot(null);
    setEditingIndex(null);
    setIsDialogOpen(true);
  }, []);

  const handleEditSlot = useCallback((slot, index) => {
    setEditingSlot({ ...slot });
    setEditingIndex(index);
    setIsDialogOpen(true);
  }, []);

  const handleSaveSlot = useCallback((slot) => {
    if (editingIndex !== null) onEditSlot(editingIndex, slot);
    else onAddSlot(slot);
    setIsDialogOpen(false);
    setEditingSlot(null);
    setEditingIndex(null);
  }, [editingIndex, onAddSlot, onEditSlot]);

  const handleBulkAction = useCallback((action) => {
    if (action.type === 'remove') onRemoveSlot(action.index);
    else if (Array.isArray(action)) action.forEach((slot) => onAddSlot(slot));
  }, [onAddSlot, onRemoveSlot]);

  return (
    <div className="flex flex-col gap-5">
      <WeeklyOverview groupedSlots={groupedSlots} />

      <div className="flex flex-col gap-3 border-t border-border-strong pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {totalSlots > 0 ? (
            <Badge size="lg" variant="brand" fill="subtle">
              <span className="tabular-nums">
                {totalSlots} slot{totalSlots === 1 ? '' : 's'} · {activeDays} day{activeDays === 1 ? '' : 's'}
              </span>
            </Badge>
          ) : (
            <Badge size="lg" variant="warning" fill="subtle">
              No slots yet
            </Badge>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <BulkActions
            customTimeSlots={customTimeSlots}
            onBulkAction={handleBulkAction}
            disabled={disabled}
          />
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full cursor-pointer sm:w-auto"
            leadingIcon={<Plus aria-hidden="true" />}
            onClick={handleAddSlot}
            disabled={disabled}
          >
            Add slot
          </Button>
        </div>
      </div>

      {error ? (
        <p className="text-body-sm text-fg-error" role="alert">{error}</p>
      ) : null}

      {totalSlots > 0 ? (
        <ul className="divide-y divide-border-default overflow-hidden rounded-sm border border-border-strong">
          {daysOfWeek.map((day) => {
            const daySlots = groupedSlots[day] || [];
            if (daySlots.length === 0) return null;
            return (
              <li key={day} className="bg-bg-primary px-4 py-3">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="text-body-sm font-medium text-fg-primary">{day}</p>
                  <p className="text-body-sm tabular-nums text-fg-secondary">
                    {daySlots.length} slot{daySlots.length === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {daySlots.map((slotObj) => (
                    <TimeSlotChip
                      key={slotObj.index}
                      slot={slotObj}
                      index={slotObj.index}
                      onEdit={handleEditSlot}
                      onRemove={onRemoveSlot}
                      disabled={disabled}
                    />
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      <TimeSlotDialog
        open={isDialogOpen}
        onClose={() => {
          setIsDialogOpen(false);
          setEditingSlot(null);
          setEditingIndex(null);
        }}
        onSave={handleSaveSlot}
        initialData={editingSlot}
        existingSlots={customTimeSlots}
        editingIndex={editingIndex}
      />
    </div>
  );
};

TimeSlotSelector.propTypes = {
  customTimeSlots: PropTypes.arrayOf(
    PropTypes.shape({
      dayOfWeek: PropTypes.string.isRequired,
      startTime: PropTypes.string.isRequired,
      endTime: PropTypes.string.isRequired,
    }),
  ),
  onAddSlot: PropTypes.func.isRequired,
  onEditSlot: PropTypes.func.isRequired,
  onRemoveSlot: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
  error: PropTypes.string,
};

export default React.memo(TimeSlotSelector);
