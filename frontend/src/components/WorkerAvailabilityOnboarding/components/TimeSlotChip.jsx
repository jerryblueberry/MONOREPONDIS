import React from 'react';
import PropTypes from 'prop-types';
import { Pencil, Trash2 } from 'lucide-react';
import { formatTime } from '../utils/timeSlotUtils';

/**
 * Neutral slot chip — full times (stacked), soft chrome, no brand blush.
 * Works in narrow calendar columns and wider mobile cards.
 */
const TimeSlotChip = ({ slot, index, onEdit, onRemove, disabled, compact = false }) => (
  <div
    className={[
      'flex w-full flex-col gap-2 rounded-sm border border-border-default bg-bg-secondary px-2.5 py-2',
      'sm:w-auto lg:w-full',
    ].join(' ')}
  >
    {compact ? (
      <p className="text-center text-body-sm tabular-nums leading-snug text-fg-primary">
        <span className="block font-medium">{formatTime(slot.startTime)}</span>
        <span className="block text-fg-secondary">to {formatTime(slot.endTime)}</span>
      </p>
    ) : (
      <p className="min-w-0 text-body-sm font-medium tabular-nums text-fg-primary">
        {formatTime(slot.startTime)}
        <span className="mx-1 font-normal text-fg-secondary">–</span>
        {formatTime(slot.endTime)}
      </p>
    )}
    <div className="flex items-center justify-center gap-1 border-t border-border-default pt-1.5">
      <button
        type="button"
        aria-label="Edit time slot"
        disabled={disabled}
        onClick={(event) => {
          event.stopPropagation();
          onEdit(slot, index);
        }}
        className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-primary hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
      >
        <Pencil className="size-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Remove time slot"
        disabled={disabled}
        onClick={(event) => {
          event.stopPropagation();
          onRemove(index);
        }}
        className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-error-subtle hover:text-fg-error focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus-error)] disabled:cursor-not-allowed disabled:text-fg-disabled"
      >
        <Trash2 className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  </div>
);

TimeSlotChip.propTypes = {
  slot: PropTypes.shape({
    startTime: PropTypes.string.isRequired,
    endTime: PropTypes.string.isRequired,
  }).isRequired,
  index: PropTypes.number.isRequired,
  onEdit: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
  compact: PropTypes.bool,
};

export default React.memo(TimeSlotChip);
