import React, { useId } from 'react';
import PropTypes from 'prop-types';
import UpcomingHolidayDatePicker from '../../AvailabilityComponent/DatePicker/UpcomingHolidayDatePicker';
import { FormDialog } from '../../ui/dialog/FormDialog';
import { Button } from '../../ui/button/button';
import { Input } from '../../ui/input/input';

const notesClassName = [
  'mt-1.5 min-h-20 w-full resize-y rounded-sm border border-border-default bg-bg-secondary px-3 py-2 text-body-sm text-fg-primary',
  'hover:border-border-strong',
  'focus-visible:border-border-brand focus-visible:bg-bg-primary focus-visible:outline-none',
  'placeholder:text-fg-tertiary',
  'disabled:cursor-not-allowed disabled:border-border-disabled disabled:bg-bg-disabled disabled:text-fg-disabled',
].join(' ');

const HolidayDialog = ({
  open,
  onClose,
  newHoliday,
  setNewHoliday,
  editingHoliday,
  setEditingHoliday,
  handleCreateOrEditHoliday,
  isCreating,
  holidayError,
  setHolidayError,
  dateOverlapWarning,
  setDateOverlapWarning,
  checkDateOverlap,
}) => {
  const nameId = useId();
  const notesId = useId();
  const canSave = Boolean(newHoliday.startDate && newHoliday.endDate) && !isCreating;

  const handleClose = () => {
    onClose();
    setEditingHoliday(null);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => { if (!next) handleClose(); }}
      onClose={handleClose}
      size="wide"
      title={editingHoliday ? 'Edit time off' : 'Add time off'}
      description="Block dates when you are unavailable."
      closeDisabled={isCreating}
      footer={(
        <div className="grid w-full grid-cols-2 gap-3 sm:ml-auto sm:flex sm:w-auto sm:shrink-0">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="w-full cursor-pointer sm:w-auto"
            onClick={handleClose}
            disabled={isCreating}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full cursor-pointer sm:w-auto"
            onClick={handleCreateOrEditHoliday}
            disabled={!canSave}
            loading={isCreating}
          >
            {isCreating ? 'Saving…' : editingHoliday ? 'Update time off' : 'Add time off'}
          </Button>
        </div>
      )}
    >
      <div className="flex flex-col gap-6">
        <div className="min-w-0">
          <label htmlFor={nameId} className="text-body-sm font-medium text-fg-primary">
            Name
            <span className="font-normal text-fg-tertiary"> (optional)</span>
          </label>
          <Input
            id={nameId}
            value={newHoliday.name}
            placeholder="e.g. Family vacation"
            autoComplete="off"
            className="mt-1.5 w-full bg-bg-secondary focus-within:bg-bg-primary"
            onChange={(event) => {
              setNewHoliday({ ...newHoliday, name: event.target.value });
              setHolidayError('');
            }}
          />
          <p className="mt-1.5 text-body-sm text-fg-secondary">
            Leave empty for an auto-generated name
          </p>
        </div>

        <UpcomingHolidayDatePicker
          newHoliday={newHoliday}
          setNewHoliday={setNewHoliday}
          editingHoliday={editingHoliday}
          setHolidayError={setHolidayError}
          dateOverlapWarning={dateOverlapWarning}
          setDateOverlapWarning={setDateOverlapWarning}
          checkDateOverlap={checkDateOverlap}
        />

        <div className="min-w-0">
          <label htmlFor={notesId} className="text-body-sm font-medium text-fg-primary">
            Notes
            <span className="font-normal text-fg-tertiary"> (optional)</span>
          </label>
          <textarea
            id={notesId}
            value={newHoliday.description}
            rows={3}
            placeholder="Any additional details"
            className={notesClassName}
            onChange={(event) => setNewHoliday({ ...newHoliday, description: event.target.value })}
          />
        </div>

        {holidayError ? (
          <p role="alert" className="text-body-sm text-fg-error">
            {holidayError}
          </p>
        ) : null}
      </div>
    </FormDialog>
  );
};

HolidayDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  newHoliday: PropTypes.object.isRequired,
  setNewHoliday: PropTypes.func.isRequired,
  editingHoliday: PropTypes.object,
  setEditingHoliday: PropTypes.func.isRequired,
  handleCreateOrEditHoliday: PropTypes.func.isRequired,
  isCreating: PropTypes.bool.isRequired,
  holidayError: PropTypes.string,
  setHolidayError: PropTypes.func.isRequired,
  dateOverlapWarning: PropTypes.string,
  setDateOverlapWarning: PropTypes.func.isRequired,
  checkDateOverlap: PropTypes.func.isRequired,
};

export default React.memo(HolidayDialog);
