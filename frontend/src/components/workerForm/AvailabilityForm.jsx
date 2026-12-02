import React, { useState, useCallback, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { toast, Toaster } from 'react-hot-toast';
import useOnboardingStore, {
  useAvailabilityMutation,
  useOnboardingQuery,
} from '../../stores/useOnboardingStore';
import { stableSerialize } from '../../utils/onboardingDirty';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchUserUpcomingHolidays,
  createUserUpcomingHoliday,
  deleteUserUpcomingHoliday,
  updateUserUpcomingHoliday,
} from '../../api/holidays';
import HolidayDisplaySection from '../AvailabilityComponent/UpcomingHoliday/HolidayDisplaySection';
import TimeSlotSelector from '../WorkerAvailabilityOnboarding/TimeSlotSelector';
import LocationTravelSection from './components/LocationTravelSection';
import HolidayDialog from './components/HolidayDialog';
import FormActions from './components/FormActions';
import { Badge } from '../ui/badge/badge';
import { ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react';
import { StatusBanner } from '../ClientComponents/ClientSettings/SettingsPrimitives';
import { Button } from '../ui/button/button';

const normalizeHolidaySelections = (raw) => {
  if (!raw) return {};
  if (Array.isArray(raw)) {
    return Object.fromEntries(
      raw.map((sel) => [
        sel.holidayId,
        { selected: Boolean(sel.selected), note: sel.note || '' },
      ]),
    );
  }
  return raw;
};

const normalizeTimeSlots = (slots = []) => (
  [...slots]
    .map((slot) => ({
      dayOfWeek: slot.dayOfWeek,
      startTime: slot.startTime,
      endTime: slot.endTime,
    }))
    .sort((a, b) => (
      String(a.dayOfWeek).localeCompare(String(b.dayOfWeek))
      || String(a.startTime).localeCompare(String(b.startTime))
      || String(a.endTime).localeCompare(String(b.endTime))
    ))
);

/**
 * Shared availability editor for onboarding step 3 and /my-schedule/edit.
 * Uses the existing saveAvailabilityStep endpoint in both modes.
 */
const AvailabilityForm = ({
  mode = 'onboarding',
  onCancel,
  onSaved,
  title,
  description,
}) => {
  const isEditMode = mode === 'edit';
  const availability = useOnboardingStore((state) => state.availability);
  const nextStep = useOnboardingStore((state) => state.nextStep);
  const availabilityStepComplete = useOnboardingStore(
    (state) => state.profileCompleteness?.completedSections?.availability
  );
  const baselineRef = useRef(null);
  const hasHydratedRef = useRef(false);
  const queryClient = useQueryClient();

  const buildAvailabilityPayload = useCallback((source) => ({
    customTimeSlots: normalizeTimeSlots(source?.customTimeSlots || []),
    kmWillingToTravel: Number(source?.kmWillingToTravel) || 20,
    suburb: (source?.suburb || '').trim(),
    holidaySelections: normalizeHolidaySelections(source?.holidaySelections),
  }), []);

  const captureBaseline = useCallback((source) => {
    baselineRef.current = stableSerialize(buildAvailabilityPayload(source));
  }, [buildAvailabilityPayload]);

  const { data: onboardingData, isLoading: isOnboardingLoading } = useOnboardingQuery();
  const {
    data: upcomingHolidays = [],
    isLoading: holidaysLoading,
    isError: holidaysError,
  } = useQuery({
    queryKey: ['userHolidays'],
    queryFn: fetchUserUpcomingHolidays,
    staleTime: 1000 * 60 * 5,
    cacheTime: 1000 * 60 * 30,
    refetchOnWindowFocus: true,
  });

  const { mutate: createHoliday, isPending: isCreating, error: createError } = useMutation({
    mutationFn: createUserUpcomingHoliday,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['userHolidays'] }),
  });

  const { mutate: deleteHoliday } = useMutation({
    mutationFn: deleteUserUpcomingHoliday,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['userHolidays'] }),
  });

  const { mutate: editHoliday } = useMutation({
    mutationFn: ({ id, data }) => updateUserUpcomingHoliday(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['userHolidays'] }),
  });

  const [openHolidayDialog, setOpenHolidayDialog] = useState(false);
  const [newHoliday, setNewHoliday] = useState({ name: '', startDate: '', endDate: '', description: '' });
  const [holidayError, setHolidayError] = useState('');
  const [editingHoliday, setEditingHoliday] = useState(null);
  const [dateOverlapWarning, setDateOverlapWarning] = useState('');

  const checkDateOverlap = useCallback((startDate, endDate, excludeHolidayId = null) => {
    if (!startDate || !endDate) return false;
    const start = new Date(startDate);
    const end = new Date(endDate);
    return upcomingHolidays.some((holiday) => {
      if (excludeHolidayId && holiday._id === excludeHolidayId) return false;
      const existingStart = new Date(holiday.startDate);
      const existingEnd = new Date(holiday.endDate);
      return (start <= existingEnd && end >= existingStart) || (existingStart <= end && existingEnd >= start);
    });
  }, [upcomingHolidays]);

  useEffect(() => {
    if (editingHoliday) {
      setNewHoliday({
        name: editingHoliday.name,
        startDate: editingHoliday.startDate.slice(0, 10),
        endDate: editingHoliday.endDate.slice(0, 10),
        description: editingHoliday.description || '',
      });
    } else {
      setNewHoliday({ name: '', startDate: '', endDate: '', description: '' });
    }
    setHolidayError('');
    setDateOverlapWarning('');
  }, [editingHoliday, openHolidayDialog]);

  const handleCreateOrEditHoliday = () => {
    setHolidayError('');
    if (!newHoliday.startDate || !newHoliday.endDate) {
      setHolidayError('Start date and end date are required.');
      return;
    }
    const holidayData = {
      ...newHoliday,
      name: newHoliday.name?.trim() || `Time Off (${new Date(newHoliday.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`,
    };
    if (new Date(newHoliday.endDate) < new Date(newHoliday.startDate)) {
      setHolidayError('End date cannot be before start date.');
      return;
    }
    const hasOverlap = upcomingHolidays.some((holiday) => {
      if (editingHoliday && holiday._id === editingHoliday._id) return false;
      const existingStart = new Date(holiday.startDate);
      const existingEnd = new Date(holiday.endDate);
      const startDate = new Date(newHoliday.startDate);
      const endDate = new Date(newHoliday.endDate);
      return startDate <= existingEnd && endDate >= existingStart;
    });
    if (hasOverlap) {
      setHolidayError('This date range overlaps with an existing holiday.');
      return;
    }
    if (editingHoliday) {
      editHoliday({ id: editingHoliday._id, data: holidayData }, {
        onSuccess: () => {
          setOpenHolidayDialog(false);
          setEditingHoliday(null);
          setNewHoliday({ name: '', startDate: '', endDate: '', description: '' });
        },
        onError: () => setHolidayError('Failed to update holiday.'),
      });
    } else {
      createHoliday(holidayData, {
        onSuccess: () => {
          setOpenHolidayDialog(false);
          setNewHoliday({ name: '', startDate: '', endDate: '', description: '' });
        },
        onError: () => setHolidayError('Failed to create holiday.'),
      });
    }
  };

  const updateAvailability = useOnboardingStore((state) => state.updateAvailability);
  const addCustomTimeSlot = useOnboardingStore((state) => state.addCustomTimeSlot);
  const removeCustomTimeSlot = useOnboardingStore((state) => state.removeCustomTimeSlot);
  const prevStep = useOnboardingStore((state) => state.prevStep);
  const { mutate: saveAvailability, isPending, error: mutationError } = useAvailabilityMutation({
    advanceStep: !isEditMode,
  });

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [validationState, setValidationState] = useState({});
  const [hydrated, setHydrated] = useState(false);
  const [locationOpen, setLocationOpen] = useState(true);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  // Sync once when needed, then lock the dirty baseline (same idea as step 2).
  useEffect(() => {
    if (hasHydratedRef.current || isOnboardingLoading) return;
    hasHydratedRef.current = true;

    const profileAvailability = onboardingData?.data?.profile?.availability;
    const storeAvailability = useOnboardingStore.getState().availability;
    const storeHasSlots = (storeAvailability.customTimeSlots || []).length > 0;
    const shouldHydrateFromApi = Boolean(
      profileAvailability
      && (isEditMode || !storeHasSlots)
    );

    if (shouldHydrateFromApi) {
      const next = {
        customTimeSlots: Array.isArray(profileAvailability.customTimeSlots)
          ? profileAvailability.customTimeSlots
          : [],
        kmWillingToTravel: profileAvailability.kmWillingToTravel || 20,
        suburb: profileAvailability.suburb || '',
        holidaySelections: normalizeHolidaySelections(profileAvailability.holidaySelections),
      };
      updateAvailability(next);
      captureBaseline(next);
    } else {
      captureBaseline(storeAvailability);
    }
    setHydrated(true);
  }, [
    isOnboardingLoading,
    onboardingData,
    isEditMode,
    updateAvailability,
    captureBaseline,
  ]);

  const travelDistance = availability.kmWillingToTravel || 20;
  const suburb = availability.suburb || '';

  const validateField = useCallback((field, value) => {
    switch (field) {
      case 'timeSlots':
        if (!availability.customTimeSlots || availability.customTimeSlots.length === 0) {
          return { error: 'At least one time slot is required', status: 'error' };
        }
        return { error: null, status: 'success' };
      case 'suburb':
        if (!value || !value.trim()) {
          return { error: 'Please enter your suburb location', status: 'error' };
        }
        return { error: null, status: 'success' };
      case 'travelDistance': {
        const dist = value || 20;
        if (isNaN(dist) || dist < 1 || dist > 100) {
          return { error: 'Travel distance must be between 1 and 100 km', status: 'error' };
        }
        if (dist < 10) {
          return { error: null, status: 'warning', message: 'A smaller radius may reduce your job match rate' };
        }
        return { error: null, status: 'success' };
      }
      default:
        return { error: null, status: 'default' };
    }
  }, [availability.customTimeSlots]);

  useEffect(() => {
    const next = {};
    const timeSlotsValidation = validateField('timeSlots', availability.customTimeSlots);
    if (touched.timeSlots || availability.customTimeSlots?.length > 0) {
      next.timeSlots = timeSlotsValidation;
    }
    const suburbValidation = validateField('suburb', suburb);
    if (touched.suburb || suburb) {
      next.suburb = suburbValidation;
    }
    const travelValidation = validateField('travelDistance', travelDistance);
    if (touched.travelDistance || travelDistance !== 20) {
      next.travelDistance = travelValidation;
    }
    setValidationState(next);
  }, [availability.customTimeSlots, suburb, travelDistance, touched, validateField]);

  const validateForm = useCallback(() => {
    const newErrors = {};
    if (!availability.customTimeSlots || availability.customTimeSlots.length === 0) {
      newErrors.timeSlots = 'Please add at least one time slot';
    }
    const travelDist = availability.kmWillingToTravel || 20;
    if (isNaN(travelDist) || travelDist < 1 || travelDist > 100) {
      newErrors.travelDistance = 'Travel distance must be between 1 and 100 km';
    }
    const suburbValue = availability.suburb || '';
    if (!suburbValue || !suburbValue.trim()) {
      newErrors.suburb = 'Please enter your suburb';
    }
    return newErrors;
  }, [availability]);

  // Keep banner / field errors in sync after Continue — hide as soon as fields are valid.
  useEffect(() => {
    if (!submitAttempted) return;
    setErrors(validateForm());
  }, [submitAttempted, validateForm]);

  const handleSubmit = useCallback((e) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setTouched({ timeSlots: true, suburb: true, travelDistance: true });
    const formErrors = validateForm();
    setErrors(formErrors);
    if (formErrors.suburb || formErrors.travelDistance) {
      setLocationOpen(true);
    }
    if (Object.keys(formErrors).length === 0) {
      const payload = buildAvailabilityPayload(availability);
      const unchanged = Boolean(
        baselineRef.current
        && stableSerialize(payload) === baselineRef.current
      );

      // Completed onboarding step with no edits — advance without a redundant POST.
      if (!isEditMode && availabilityStepComplete && unchanged) {
        nextStep();
        return;
      }

      // Edit mode with no changes — close without POSTing.
      if (isEditMode && unchanged) {
        onSaved?.({ success: true, skipped: true });
        return;
      }

      saveAvailability(payload, {
        onSuccess: (data) => {
          if (!data?.success) return;
          captureBaseline(payload);
          if (isEditMode) {
            toast.success('Availability saved');
            onSaved?.(data);
          }
        },
        onError: (err) => {
          toast.error(err?.message || 'Could not save your availability. Please try again.');
        },
      });
      return;
    }
    const labels = Object.keys(formErrors).map((field) => {
      if (field === 'timeSlots') return 'working hours';
      if (field === 'suburb') return 'location';
      if (field === 'travelDistance') return 'travel radius';
      return field;
    });
    toast.error(`Please complete: ${labels.join(', ')}`);
  }, [
    availability,
    saveAvailability,
    validateForm,
    isEditMode,
    onSaved,
    buildAvailabilityPayload,
    captureBaseline,
    availabilityStepComplete,
    nextStep,
  ]);

  const handleBack = useCallback(() => {
    if (isEditMode) {
      onCancel?.();
      return;
    }
    prevStep();
  }, [isEditMode, onCancel, prevStep]);

  const handleAddSlot = useCallback((slot) => {
    addCustomTimeSlot(slot);
    setTouched((prev) => ({ ...prev, timeSlots: true }));
  }, [addCustomTimeSlot]);

  const handleEditSlot = useCallback((index, slot) => {
    const updatedSlots = [...availability.customTimeSlots];
    updatedSlots[index] = slot;
    updateAvailability({ customTimeSlots: updatedSlots });
    setTouched((prev) => ({ ...prev, timeSlots: true }));
  }, [availability.customTimeSlots, updateAvailability]);

  const handleRemoveSlot = useCallback((index) => {
    removeCustomTimeSlot(index);
    setTouched((prev) => ({ ...prev, timeSlots: true }));
  }, [removeCustomTimeSlot]);

  const handleSuburbChange = useCallback((val) => {
    updateAvailability({ suburb: val });
    setTouched((prev) => ({ ...prev, suburb: true }));
  }, [updateAvailability]);

  const handleTravelDistanceChange = useCallback((val) => {
    updateAvailability({ kmWillingToTravel: val });
    setTouched((prev) => ({ ...prev, travelDistance: true }));
  }, [updateAvailability]);

  if (isOnboardingLoading || !hydrated) {
    return (
      <div className="flex w-full flex-col gap-6" aria-hidden="true">
        <div className="h-12 animate-pulse rounded-sm bg-bg-tertiary" />
        <div className="h-64 animate-pulse rounded-md border border-border-default bg-bg-elevated" />
      </div>
    );
  }

  const slotCount = availability.customTimeSlots?.length || 0;
  const uniqueDays = new Set(
    (availability.customTimeSlots || []).map((s) => s.dayOfWeek).filter(Boolean)
  ).size;
  const hasReviewData = slotCount > 0 || Boolean(suburb);

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-h-full w-full flex-1 flex-col gap-6">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-5">
        {isEditMode || title || description ? (
          <header className="min-w-0">
            <h1 className="text-display-xs font-semibold text-fg-primary">
              {title || 'Edit availability'}
            </h1>
            <p className="mt-2 max-w-2xl text-body-sm text-fg-secondary">
              {description
                || 'Update your schedule, location, and time off.'}
            </p>
          </header>
        ) : null}

        {!isEditMode && hasReviewData ? (
          <StatusBanner variant="info" title="Review your availability">
            You have {slotCount} time slot{slotCount === 1 ? '' : 's'} across {uniqueDays} day
            {uniqueDays === 1 ? '' : 's'}
            {suburb ? ` near ${suburb}` : ''}. Confirm location and travel radius before continuing.
          </StatusBanner>
        ) : null}

        {isPending ? (
          <p className="text-body-sm text-fg-secondary" role="status">Saving your availability…</p>
        ) : null}

        {submitAttempted && Object.keys(errors).length > 0 ? (
          <div id="availability-error-summary">
            <StatusBanner variant="warning" title="A few details are still needed">
              {(() => {
                const labels = Object.keys(errors).map((field) => {
                  if (field === 'timeSlots') return 'working hours';
                  if (field === 'suburb') return 'suburb';
                  if (field === 'travelDistance') return 'travel radius';
                  return field;
                });
                const list = labels.length <= 2
                  ? labels.join(' and ')
                  : `${labels.slice(0, -1).join(', ')}, and ${labels[labels.length - 1]}`;
                return `Add ${list} to continue. This notice clears once they are complete.`;
              })()}
            </StatusBanner>
          </div>
        ) : null}

        <section
          className={`rounded-md border bg-bg-primary px-4 py-5 sm:px-5 ${errors.timeSlots ? 'border-border-error' : 'border-border-default'}`}
          aria-labelledby="working-hours-heading"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h2 id="working-hours-heading" className="text-body-md font-semibold text-fg-primary">
                Working hours
              </h2>
              <p className="mt-1 text-body-sm text-fg-secondary">
                Add the days and times you can work. Required for matching.
              </p>
              {slotCount > 0 ? (
                <p className="mt-2 text-body-sm text-fg-secondary">
                  <span className="font-medium text-fg-primary tabular-nums">{slotCount}</span>
                  {' '}slot{slotCount === 1 ? '' : 's'} ·{' '}
                  <span className="font-medium text-fg-primary tabular-nums">{uniqueDays}</span>
                  {' '}day{uniqueDays === 1 ? '' : 's'}
                </p>
              ) : null}
            </div>
            {slotCount > 0 || touched.timeSlots ? (
              <Badge
                size="lg"
                variant={slotCount > 0 ? 'success' : 'error'}
                fill="subtle"
              >
                {slotCount > 0 ? 'Complete' : 'Required'}
              </Badge>
            ) : null}
          </div>
          <div className="mt-6">
            <TimeSlotSelector
              customTimeSlots={availability.customTimeSlots || []}
              onAddSlot={handleAddSlot}
              onEditSlot={handleEditSlot}
              onRemoveSlot={handleRemoveSlot}
              disabled={isPending}
              error={errors.timeSlots}
            />
          </div>
          {touched.timeSlots && validationState.timeSlots?.status === 'error' ? (
            <p className="mt-4 text-body-sm text-fg-error" role="alert">
              Add at least one time slot so employers know when you are free.
            </p>
          ) : null}
        </section>

        <section className="rounded-md border border-border-default bg-bg-primary">
          <button
            type="button"
            id="location-travel-trigger"
            aria-expanded={locationOpen}
            aria-controls="location-travel-panel"
            onClick={() => setLocationOpen((open) => !open)}
            className="flex w-full cursor-pointer items-start gap-3 px-4 py-5 text-left sm:px-5 focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
          >
            <div className="min-w-0 flex-1">
              <h2 className="text-body-md font-semibold text-fg-primary">Location and travel</h2>
              <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
                Your suburb and travel radius help employers find workers nearby.
              </p>
              {!locationOpen ? (
                suburb ? (
                  <div className="mt-3 grid grid-cols-1 gap-3 rounded-sm border border-border-strong bg-bg-secondary px-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-4 sm:px-4">
                    <div className="min-w-0">
                      <p className="text-body-sm text-fg-secondary">Suburb</p>
                      <p className="mt-0.5 truncate text-body-md font-medium text-fg-primary">
                        {suburb}
                      </p>
                    </div>
                    <div
                      className="hidden h-8 w-px bg-border-default sm:block"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 sm:text-right">
                      <p className="text-body-sm text-fg-secondary">Travel radius</p>
                      <p className="mt-0.5 text-body-md font-medium tabular-nums text-fg-brand">
                        {travelDistance} km
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 rounded-sm border border-dashed border-border-strong bg-bg-secondary px-3 py-3 text-body-sm text-fg-secondary sm:px-4">
                    Add your suburb and travel radius
                  </p>
                )
              ) : null}
            </div>
            <ChevronDown
              className={`mt-0.5 size-5 shrink-0 text-fg-secondary transition-transform ${locationOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
          {locationOpen ? (
            <div
              id="location-travel-panel"
              role="region"
              aria-labelledby="location-travel-trigger"
              className="border-t border-border-default px-4 pb-4 pt-4 sm:px-6 sm:pb-6"
            >
              <LocationTravelSection
                availability={availability}
                updateAvailability={updateAvailability}
                errors={errors}
                setErrors={setErrors}
                touched={touched}
                validationState={validationState}
                onSuburbChange={handleSuburbChange}
                onTravelDistanceChange={handleTravelDistanceChange}
              />
            </div>
          ) : null}
        </section>

        <section
          className="rounded-md border border-border-default bg-bg-primary px-4 py-5 sm:px-5"
          aria-labelledby="time-off-heading"
        >
          <div className="min-w-0">
            <h2 id="time-off-heading" className="text-body-md font-semibold text-fg-primary">
              Upcoming time off
            </h2>
            <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
              Block dates when you are unavailable. Optional — feeds matching blackouts.
            </p>
          </div>
          <div className="mt-6">
            <HolidayDisplaySection
              upcomingHolidays={upcomingHolidays}
              holidaysLoading={holidaysLoading}
              holidaysError={holidaysError}
              setOpenHolidayDialog={setOpenHolidayDialog}
              setEditingHoliday={setEditingHoliday}
              deleteHoliday={deleteHoliday}
              minimal
            />
          </div>
        </section>

        {mutationError ? (
          <p className="rounded-md bg-bg-error-subtle px-3 py-2 text-body-sm text-fg-error" role="alert">
            {mutationError?.message || mutationError || 'Could not save your availability. Please try again.'}
          </p>
        ) : null}
      </div>

      {isEditMode ? (
        <FormActions
          onBack={handleBack}
          isPending={isPending}
          backText="Cancel"
          submitText="Save changes"
          pendingText="Saving…"
          showSubmitTrailingIcon={false}
        />
      ) : (
        <div className="mt-auto flex flex-col-reverse gap-3 border-t border-border-strong pt-6 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="w-full cursor-pointer sm:w-auto"
            leadingIcon={<ArrowLeft aria-hidden="true" />}
            onClick={handleBack}
            disabled={isPending}
          >
            Back
          </Button>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:gap-3">
            <p className="text-body-sm text-fg-secondary sm:mr-1">
              Add at least one slot and your suburb to continue.
            </p>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full cursor-pointer sm:w-auto"
              loading={isPending}
              trailingIcon={isPending ? null : <ArrowRight aria-hidden="true" />}
            >
              {isPending ? 'Saving…' : 'Continue to references'}
            </Button>
          </div>
        </div>
      )}

      <HolidayDialog
        open={openHolidayDialog}
        onClose={() => setOpenHolidayDialog(false)}
        newHoliday={newHoliday}
        setNewHoliday={setNewHoliday}
        editingHoliday={editingHoliday}
        setEditingHoliday={setEditingHoliday}
        handleCreateOrEditHoliday={handleCreateOrEditHoliday}
        isCreating={isCreating}
        holidayError={holidayError || createError?.message}
        setHolidayError={setHolidayError}
        dateOverlapWarning={dateOverlapWarning}
        setDateOverlapWarning={setDateOverlapWarning}
        checkDateOverlap={checkDateOverlap}
      />
    </form>
  );
};

AvailabilityForm.propTypes = {
  mode: PropTypes.oneOf(['onboarding', 'edit']),
  onCancel: PropTypes.func,
  onSaved: PropTypes.func,
  title: PropTypes.string,
  description: PropTypes.string,
};

export default React.memo(AvailabilityForm);
