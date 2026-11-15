import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import dayjs from 'dayjs';
import { Plus } from 'lucide-react';
import { FormDrawer } from '../../ui/dialog';
import { Button } from '../../ui/button/button';
import { useAuth } from '../../../context/AuthContext';
import AddProgressNoteDrawer from './AddProgressNoteDrawer';
import TimesheetProgressNote from './TimesheetProgressNote';

const ProgressNoteDrawer = ({ open, onClose, selectedTimesheet, timesheet }) => {
  const { user } = useAuth();
  const canMutate = user?.role === 'worker' || user?.role === 'admin';
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const activeTimesheet = selectedTimesheet || timesheet;

  useEffect(() => {
    if (!open) {
      setEditorOpen(false);
      setEditingNote(null);
    }
  }, [open]);

  const description = activeTimesheet
    ? `For ${activeTimesheet.clientName || 'client'}${
        activeTimesheet.clockIn
          ? ` · ${dayjs(activeTimesheet.clockIn).format('MMM D, YYYY')}`
          : ''
      }`
    : 'Review and add progress notes for this session.';

  const handleClose = () => {
    setEditorOpen(false);
    setEditingNote(null);
    onClose?.();
  };

  const openEditor = (note = null) => {
    setEditingNote(note);
    setEditorOpen(true);
  };

  // Keep only one FormDrawer mounted at a time so list and editor never fight for focus/z-index.
  if (canMutate && editorOpen) {
    return (
      <AddProgressNoteDrawer
        open={open && editorOpen}
        onClose={() => {
          setEditorOpen(false);
          setEditingNote(null);
        }}
        selectedTimesheet={activeTimesheet}
        note={editingNote}
      />
    );
  }

  return (
    <FormDrawer
      open={open}
      onOpenChange={(next) => {
        if (!next) handleClose();
      }}
      title="Progress notes"
      description={description}
      onClose={handleClose}
      footer={(
        <div className={`grid grid-cols-1 gap-3 ${canMutate ? 'sm:grid-cols-2' : ''}`}>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={handleClose}
            className="w-full cursor-pointer"
          >
            Close
          </Button>
          {canMutate ? (
            <Button
              type="button"
              variant="primary"
              size="lg"
              leadingIcon={<Plus aria-hidden="true" />}
              onClick={() => openEditor(null)}
              disabled={!activeTimesheet?._id}
              className="w-full cursor-pointer"
            >
              Add note
            </Button>
          ) : null}
        </div>
      )}
    >
      <TimesheetProgressNote
        timesheet={activeTimesheet}
        onEdit={canMutate ? (note) => {
          if (note?.status !== 'draft' || note?.lockedAt) return;
          openEditor(note);
        } : undefined}
        canMutate={canMutate}
      />
    </FormDrawer>
  );
};

ProgressNoteDrawer.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  selectedTimesheet: PropTypes.object,
  timesheet: PropTypes.object,
};

export default ProgressNoteDrawer;
