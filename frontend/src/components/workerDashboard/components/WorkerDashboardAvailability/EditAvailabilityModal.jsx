import { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import useOnboardingStore, { useAvailabilityMutation } from '../../../../stores/useOnboardingStore';
import { FormDialog } from '../../../ui/dialog';
import { Button } from '../../../ui/button/button';
import { Badge } from '../../../ui/badge/badge';
import TimeSlotSelector from '../../../WorkerAvailabilityOnboarding/TimeSlotSelector';
import LocationPreferenceCard from './Components/EditComponents/LocationPreferenceCard';

const toMinutes = (time) => {
  if (!time || typeof time !== 'string' || !time.includes(':')) return 0;
  const [h, m] = time.split(':').map(Number);
  if ([h, m].some((n) => Number.isNaN(n))) return 0;
  return h * 60 + m;
};

const normalizeSlots = (slots = []) => (
  slots
    .filter((slot) => slot?.dayOfWeek && slot?.startTime && slot?.endTime)
    .map((slot) => ({
      dayOfWeek: slot.dayOfWeek,
      startTime: String(slot.startTime).slice(0, 5),
      endTime: String(slot.endTime).slice(0, 5),
    }))
);

function EditAvailabilityModal({ open, onClose, initialData, onSave }) {
  const [suburb, setSuburb] = useState(initialData?.suburb || '');
  const [kmWillingToTravel, setKmWillingToTravel] = useState(initialData?.kmWillingToTravel || 10);
  const [customTimeSlots, setCustomTimeSlots] = useState(() => normalizeSlots(initialData?.customTimeSlots));
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({ suburb: '', km: '', slots: '' });
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const updateAvailability = useOnboardingStore((state) => state.updateAvailability);
  const { mutate: saveAvailability, isPending, error: mutationError } = useAvailabilityMutation();
  const saving = Boolean(isPending);

  const totalHours = useMemo(() => {
    const minutes = customTimeSlots.reduce((sum, slot) => {
      const duration = toMinutes(slot.endTime) - toMinutes(slot.startTime);
      return duration > 0 ? sum + duration : sum;
    }, 0);
    return Math.round((minutes / 60) * 10) / 10;
  }, [customTimeSlots]);

  const availableDays = useMemo(
    () => new Set(customTimeSlots.map((slot) => slot.dayOfWeek)).size,
    [customTimeSlots],
  );

  useEffect(() => {
    if (!open) return;
    setSuburb(initialData?.suburb || '');
    setKmWillingToTravel(Math.max(Number(initialData?.kmWillingToTravel) || 10, 1));
    setCustomTimeSlots(normalizeSlots(initialData?.customTimeSlots));
    setError(null);
    setFieldErrors({ suburb: '', km: '', slots: '' });
    setHasUnsavedChanges(false);
  }, [open, initialData]);

  const markDirty = useCallback(() => setHasUnsavedChanges(true), []);

  const handleAddSlot = useCallback((slot) => {
    setCustomTimeSlots((prev) => [...prev, slot]);
    setFieldErrors((prev) => ({ ...prev, slots: '' }));
    markDirty();
  }, [markDirty]);

  const handleEditSlot = useCallback((index, slot) => {
    setCustomTimeSlots((prev) => prev.map((item, itemIndex) => (itemIndex === index ? slot : item)));
    setFieldErrors((prev) => ({ ...prev, slots: '' }));
    markDirty();
  }, [markDirty]);

  const handleRemoveSlot = useCallback((index) => {
    setCustomTimeSlots((prev) => prev.filter((_, itemIndex) => itemIndex !== index));
    markDirty();
  }, [markDirty]);

  const validate = useCallback(() => {
    const nextErrors = { suburb: '', km: '', slots: '' };
    let valid = true;

    if (!suburb?.trim()) {
      nextErrors.suburb = 'Suburb is required';
      valid = false;
    }

    const km = Number(kmWillingToTravel);
    if (!Number.isFinite(km) || km < 1) {
      nextErrors.km = 'Travel distance must be at least 1 km';
      valid = false;
    } else if (km > 100) {
      nextErrors.km = 'Travel distance cannot exceed 100 km';
      valid = false;
    }

    if (customTimeSlots.length === 0) {
      nextErrors.slots = 'Add at least one time slot';
      valid = false;
    }

    setFieldErrors(nextErrors);
    return valid;
  }, [suburb, kmWillingToTravel, customTimeSlots]);

  const handleSave = useCallback(() => {
    setError(null);
    if (!validate()) return;

    const availabilityData = {
      suburb: suburb.trim(),
      kmWillingToTravel: Number(kmWillingToTravel),
      customTimeSlots: normalizeSlots(customTimeSlots),
    };

    updateAvailability(availabilityData);
    saveAvailability(availabilityData, {
      onSuccess: () => {
        setHasUnsavedChanges(false);
        onSave?.(availabilityData);
        onClose();
      },
      onError: (err) => {
        setError(err.message || 'Failed to save availability');
      },
    });
  }, [
    validate,
    suburb,
    kmWillingToTravel,
    customTimeSlots,
    updateAvailability,
    saveAvailability,
    onSave,
    onClose,
  ]);

  const handleClose = useCallback(() => {
    if (saving) return;
    if (hasUnsavedChanges) {
      if (window.confirm('You have unsaved changes. Close without saving?')) onClose();
      return;
    }
    onClose();
  }, [saving, hasUnsavedChanges, onClose]);

  const bannerText = error || mutationError?.message || fieldErrors.slots || null;
  const saveDisabled = saving || !suburb?.trim() || customTimeSlots.length === 0;

  return (
    <FormDialog
      open={open}
      size="wide"
      title="Edit availability"
      description="Update when and where you can work. Same layout as onboarding."
      onOpenChange={(next) => { if (!next) handleClose(); }}
      onClose={handleClose}
      closeDisabled={saving}
      banner={bannerText ? (
        <p
          role="alert"
          className="mx-4 mt-4 rounded-sm bg-bg-error-subtle px-3 py-2 text-body-sm text-fg-error sm:mx-6"
        >
          {bannerText}
        </p>
      ) : null}
      footer={(
        <>
          <p className="text-body-sm text-fg-secondary sm:mr-auto">
            <span className="tabular-nums font-medium text-fg-primary">{totalHours}</span>
            {' hrs · '}
            <span className="tabular-nums font-medium text-fg-primary">{availableDays}</span>
            {' of 7 days · '}
            <span className="tabular-nums font-medium text-fg-primary">{customTimeSlots.length}</span>
            {' slots'}
            {hasUnsavedChanges ? ' · Unsaved' : ''}
          </p>
          <div className="grid grid-cols-2 gap-3 sm:flex sm:shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={handleClose}
              disabled={saving}
              className="w-full cursor-pointer sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={handleSave}
              disabled={saveDisabled}
              loading={saving}
              className="w-full cursor-pointer sm:w-auto"
            >
              Save changes
            </Button>
          </div>
        </>
      )}
    >
      <div className="flex flex-col gap-6">
        <section className="rounded-md border border-border-default bg-bg-primary p-4 sm:p-6">
          <div className="min-w-0">
            <h2 className="text-body-md font-medium text-fg-primary">Location and travel</h2>
            <p className="mt-1 text-body-sm text-fg-secondary">
              Your suburb and travel radius help clients find workers nearby.
            </p>
          </div>
          <div className="mt-6">
            <LocationPreferenceCard
              showHeading={false}
              suburb={suburb}
              onSuburbChange={(value) => {
                setSuburb(value);
                markDirty();
                if (fieldErrors.suburb) setFieldErrors((prev) => ({ ...prev, suburb: '' }));
              }}
              kmWillingToTravel={kmWillingToTravel}
              onKmChange={(_event, value) => {
                setKmWillingToTravel(value);
                markDirty();
                if (fieldErrors.km) setFieldErrors((prev) => ({ ...prev, km: '' }));
              }}
              errors={{ suburb: fieldErrors.suburb, km: fieldErrors.km }}
              disabled={saving}
            />
          </div>
        </section>

        <section className="rounded-md border border-border-default bg-bg-primary p-4 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-body-md font-medium text-fg-primary">Working hours</h2>
              <p className="mt-1 text-body-sm text-fg-secondary">
                Add days and times. Edit or remove a slot from the chips below.
              </p>
            </div>
            {customTimeSlots.length > 0 ? (
              <Badge size="lg" variant="brand" fill="subtle">
                {customTimeSlots.length} slot{customTimeSlots.length === 1 ? '' : 's'}
              </Badge>
            ) : null}
          </div>
          <div className="mt-6">
            <TimeSlotSelector
              customTimeSlots={customTimeSlots}
              onAddSlot={handleAddSlot}
              onEditSlot={handleEditSlot}
              onRemoveSlot={handleRemoveSlot}
              disabled={saving}
              error={fieldErrors.slots || null}
            />
          </div>
        </section>
      </div>
    </FormDialog>
  );
}

EditAvailabilityModal.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func,
  initialData: PropTypes.shape({
    suburb: PropTypes.string,
    kmWillingToTravel: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    customTimeSlots: PropTypes.array,
  }),
};

export default EditAvailabilityModal;
