import React from 'react';
import PropTypes from 'prop-types';
import { Pencil, Trash2 } from 'lucide-react';
import { formatTime } from '../utils/timeSlotUtils';

const TimeSlotChip = ({ slot, index, onEdit, onRemove, disabled }) => (
  <div className="inline-flex max-w-full items-center gap-1.5 rounded-sm border border-border-brand bg-bg-brand-subtle py-1.5 pl-3 pr-1 shadow-xs">
    <p className="min-w-0 truncate text-body-sm font-medium tabular-nums text-fg-brand">
      {formatTime(slot.startTime)}
      <span className="mx-1 text-fg-secondary">–</span>
      {formatTime(slot.endTime)}
    </p>
    <button
      type="button"
      aria-label="Edit time slot"
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onEdit(slot, index);
      }}
      className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-brand hover:bg-bg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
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
      className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-error hover:bg-bg-error-subtle focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus-error)] disabled:cursor-not-allowed disabled:text-fg-disabled"
    >
      <Trash2 className="size-3.5" aria-hidden="true" />
    </button>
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
};

export default React.memo(TimeSlotChip);
