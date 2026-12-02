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
import { DAY_SHORT } from './utils/timeSlotUtils';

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
  const daysWithSlots = useMemo(
    () => daysOfWeek.filter((day) => (groupedSlots[day] || []).length > 0),
    [groupedSlots],
  );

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

      <div className="flex flex-col gap-3 border-t border-border-default pt-4">
        <div className="flex flex-col gap-3 min-[420px]:flex-row min-[420px]:flex-wrap min-[420px]:items-center">
          {totalSlots > 0 ? (
            <Badge size="lg" variant="gray" fill="subtle">
              <span className="tabular-nums">
                {totalSlots} slot{totalSlots === 1 ? '' : 's'} · {activeDays} day{activeDays === 1 ? '' : 's'}
              </span>
            </Badge>
          ) : (
            <Badge size="lg" variant="warning" fill="subtle">
              No slots yet
            </Badge>
          )}
          <Button
            type="button"
            variant="primary"
            size="md"
            className="w-full cursor-pointer min-[420px]:ml-auto min-[420px]:w-auto"
            leadingIcon={<Plus aria-hidden="true" />}
            onClick={handleAddSlot}
            disabled={disabled}
          >
            Add slot
          </Button>
        </div>
        <BulkActions
          customTimeSlots={customTimeSlots}
          onBulkAction={handleBulkAction}
          disabled={disabled}
        />
      </div>

      {error ? (
        <p className="text-body-sm text-fg-error" role="alert">{error}</p>
      ) : null}

      {totalSlots > 0 ? (
        <>
          {/* Mobile / tablet: stacked day cards */}
          <ul className="flex flex-col gap-3 lg:hidden" aria-label="Availability by day">
            {daysWithSlots.map((day) => {
              const daySlots = groupedSlots[day] || [];
              return (
                <li
                  key={day}
                  className="rounded-sm border border-border-default bg-bg-primary px-3 py-3 sm:px-4"
                >
                  <div className="mb-3 flex items-center justify-between gap-3 border-b border-border-default pb-3">
                    <div className="min-w-0">
                      <p className="text-body-sm font-medium text-fg-primary">{day}</p>
                      <p className="mt-0.5 text-body-sm tabular-nums text-fg-secondary">
                        {daySlots.length} slot{daySlots.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    <span
                      className="inline-flex size-9 shrink-0 items-center justify-center rounded-sm border border-border-default bg-bg-secondary text-body-sm font-medium text-fg-primary"
                      aria-hidden="true"
                    >
                      {DAY_SHORT[day]}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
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

          {/* Large screens: neutral 7-column calendar */}
          <div
            className="hidden overflow-hidden rounded-sm border border-border-default bg-bg-primary lg:block"
            role="table"
            aria-label="Weekly availability calendar"
          >
            <div className="grid grid-cols-7 divide-x divide-border-default border-b border-border-default bg-bg-secondary" role="row">
              {daysOfWeek.map((day) => {
                const daySlots = groupedSlots[day] || [];
                const active = daySlots.length > 0;
                return (
                  <div
                    key={`head-${day}`}
                    role="columnheader"
                    className="flex flex-col items-center justify-center gap-1 px-1 py-3 sm:gap-1.5 sm:px-2 sm:py-3.5"
                  >
                    <p className="text-body-sm font-medium text-fg-primary">
                      <span className="sr-only">{day}</span>
                      <span aria-hidden="true">{DAY_SHORT[day]}</span>
                    </p>
                    <p
                      className={[
                        'text-body-sm tabular-nums',
                        active ? 'font-medium text-fg-primary' : 'text-fg-tertiary',
                      ].join(' ')}
                    >
                      {active ? daySlots.length : '—'}
                    </p>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-7 divide-x divide-border-default" role="row">
              {daysOfWeek.map((day) => {
                const daySlots = groupedSlots[day] || [];
                const active = daySlots.length > 0;
                return (
                  <div
                    key={`body-${day}`}
                    role="cell"
                    className={[
                      'flex min-h-[11rem] flex-col gap-2 p-2 xl:p-2.5',
                      active ? 'bg-bg-primary' : 'bg-bg-secondary',
                    ].join(' ')}
                  >
                    {active ? (
                      daySlots.map((slotObj) => (
                        <TimeSlotChip
                          key={slotObj.index}
                          slot={slotObj}
                          index={slotObj.index}
                          onEdit={handleEditSlot}
                          onRemove={onRemoveSlot}
                          disabled={disabled}
                          compact
                        />
                      ))
                    ) : (
                      <p className="m-auto text-body-sm text-fg-tertiary">Off</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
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
