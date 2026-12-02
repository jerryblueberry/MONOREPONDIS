import { useCallback, useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format } from 'date-fns';
import { useNavigate } from 'react-router-dom';
import { Plus, X } from 'lucide-react';
import ClientProfileShell from '../../../components/ClientComponents/ClientProfile/ClientProfileShell';
import { ProfileFormSkeleton } from '../../../components/ClientComponents/ClientProfile/ProfileFormSkeleton';
import {
  ProfileFieldSelect,
  SettingsCard,
  SettingsToggle,
  StatusBanner,
} from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { Checkbox } from '../../../components/ui/checkbox';
import { DateField } from '../../../components/ui/fields/DateField';
import { SuburbSearchField } from '../../../components/ui/fields/SuburbSearchField';
import { TextField } from '../../../components/ui/fields/TextField';
import RichTextField from '../../../components/ui/rich-text/RichTextField';
import { useClientProfile, usePreferences } from '../../../stores/useClientProfileStore';
import {
  DAYS,
  DAY_LABELS,
  DAY_SHORT_LABELS,
  DIETARY_RESTRICTION_LABELS,
  DIETARY_RESTRICTIONS,
  normalizeAvailability,
  PREFERRED_AGE_GROUP,
  PREFERRED_AGE_GROUP_LABELS,
  PREFERRED_WORKER_GENDER,
  PREFERRED_WORKER_GENDER_LABELS,
  SUPPORT_CATEGORIES,
  SUPPORT_CATEGORY_LABELS,
  TIME_SLOTS,
  TIME_SLOT_HINTS,
  TIME_SLOT_LABELS,
  WEEKDAYS,
  WEEKEND_DAYS,
} from '../../../components/ClientComponents/ClientOnboarding/constants';
import { cn } from '../../../lib/cn';

const NOTES_MAX = 800;
const NOTES_EDITOR = '[&_.ql-editor]:min-h-48';
const SESSION_DURATIONS = [15, 30, 45, 60, 90, 120];

const preferencesSchema = z.object({
  supportCategories: z.array(z.enum(SUPPORT_CATEGORIES)).min(1, 'Select at least one support category'),
  serviceRegions: z.array(z.string().min(1)).min(1, 'Add at least one service region'),
  workerPreferences: z
    .object({
      preferredGender: z.enum(PREFERRED_WORKER_GENDER).optional(),
      preferredAgeGroup: z.enum(PREFERRED_AGE_GROUP).optional(),
      preferredExperienceAreas: z.array(z.string()).optional(),
      notes: z.string().optional(),
    })
    .optional(),
  culturalPreferences: z
    .object({
      dietaryRequirements: z
        .object({
          restrictions: z.array(z.enum(DIETARY_RESTRICTIONS)).optional(),
          allergyDetails: z.array(z.string()).optional(),
          notes: z.string().optional(),
        })
        .optional(),
      religiousConsiderations: z
        .object({
          faith: z.array(z.string()).optional(),
          observances: z.array(z.string()).optional(),
          genderSensitivity: z.boolean().optional(),
          notes: z.string().optional(),
        })
        .optional(),
      lifestyleNotes: z
        .object({
          habits: z.array(z.string()).optional(),
          interests: z.array(z.string()).optional(),
          values: z.array(z.string()).optional(),
          notes: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
  availability: z
    .array(
      z.object({
        day: z.enum(DAYS),
        timeSlots: z.array(z.enum(TIME_SLOTS)),
      }),
    )
    .optional(),
  serviceDelivery: z
    .object({
      inPerson: z.boolean().optional(),
      remote: z.boolean().optional(),
      preferredStartDate: z.string().optional(),
      sessionDurationMins: z.number().int().positive().optional(),
    })
    .optional(),
  specialRequirements: z.string().optional(),
});

const dayLabel = (day) => DAY_LABELS[day] || day;
const dayShort = (day) => DAY_SHORT_LABELS[day] || day;
const slotLabel = (slot) => TIME_SLOT_LABELS[slot] || slot;

const parseAllergyList = (value) => {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

/** Faith / tag lists: accept array or legacy comma-separated string. */
const parseStringList = (value) => {
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => String(item).split(','))
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

const firstErrorPath = (errors, prefix = '') => {
  if (!errors || typeof errors !== 'object') return null;
  for (const [key, value] of Object.entries(errors)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (!value || typeof value !== 'object') continue;
    if (typeof value.message === 'string') return path;
    const nested = firstErrorPath(value, path);
    if (nested) return nested;
  }
  return null;
};

const ChipList = ({ items = [], onRemove, emptyLabel }) => {
  if (!items.length) {
    return <p className="text-body-sm text-fg-secondary">{emptyLabel}</p>;
  }
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item}>
          <span className="inline-flex items-center gap-1 rounded-sm border border-border-default bg-bg-secondary px-2 py-1 text-body-sm text-fg-primary">
            {item}
            {onRemove ? (
              <button
                type="button"
                className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-sm text-fg-tertiary hover:bg-bg-primary hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                aria-label={`Remove ${item}`}
                onClick={() => onRemove(item)}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
};

const TagInput = ({ label, value, onChange, onAdd, placeholder, disabled }) => (
  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-end">
    <div className="min-w-0 flex-1">
      <TextField
        label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        inputClassName="bg-bg-secondary"
        disabled={disabled}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            onAdd();
          }
        }}
      />
    </div>
    <Button
      type="button"
      variant="secondary"
      size="md"
      className="h-12 cursor-pointer shrink-0 px-3"
      disabled={disabled || !value.trim()}
      onClick={onAdd}
    >
      <Plus className="h-4 w-4" aria-hidden="true" />
      Add
    </Button>
  </div>
);

const NotesField = ({ name, control, label, placeholder, disabled, error }) => (
  <div className="py-4" data-field={name}>
    <Controller
      name={name}
      control={control}
      render={({ field }) => (
        <RichTextField
          label={label || undefined}
          value={field.value || ''}
          onChange={field.onChange}
          placeholder={placeholder}
          maxLength={NOTES_MAX}
          disabled={disabled}
          error={error}
          editorClassName={NOTES_EDITOR}
          showCount
        />
      )}
    />
  </div>
);

const Preferences = () => {
  const navigate = useNavigate();
  const { data: preferences, isLoading, isError, error, update, isUpdating, refetch } = usePreferences();
  const { data: profile } = useClientProfile();
  const isOrganization = (profile?.accountType || 'individual') === 'organization';

  const [regionInput, setRegionInput] = useState('');
  const [allergyInput, setAllergyInput] = useState('');
  const [faithInput, setFaithInput] = useState('');
  const [observanceInput, setObservanceInput] = useState('');
  const [habitInput, setHabitInput] = useState('');
  const [interestInput, setInterestInput] = useState('');
  const [valueInput, setValueInput] = useState('');

  const defaultValues = useMemo(
    () => ({
      supportCategories: preferences?.supportCategories || [],
      serviceRegions: preferences?.serviceRegions || [],
      workerPreferences: {
        preferredGender: preferences?.workerPreferences?.preferredGender || 'any',
        preferredAgeGroup: preferences?.workerPreferences?.preferredAgeGroup || 'any',
        preferredExperienceAreas: preferences?.workerPreferences?.preferredExperienceAreas || [],
        notes: preferences?.workerPreferences?.notes || '',
      },
      culturalPreferences: {
        dietaryRequirements: {
          restrictions: preferences?.culturalPreferences?.dietaryRequirements?.restrictions || [],
          allergyDetails: parseAllergyList(
            preferences?.culturalPreferences?.dietaryRequirements?.allergyDetails,
          ),
          notes: preferences?.culturalPreferences?.dietaryRequirements?.notes || '',
        },
        religiousConsiderations: {
          faith: parseStringList(
            preferences?.culturalPreferences?.religiousConsiderations?.faith,
          ),
          observances: preferences?.culturalPreferences?.religiousConsiderations?.observances || [],
          genderSensitivity:
            preferences?.culturalPreferences?.religiousConsiderations?.genderSensitivity || false,
          notes: preferences?.culturalPreferences?.religiousConsiderations?.notes || '',
        },
        lifestyleNotes: {
          habits: preferences?.culturalPreferences?.lifestyleNotes?.habits || [],
          interests: preferences?.culturalPreferences?.lifestyleNotes?.interests || [],
          values: preferences?.culturalPreferences?.lifestyleNotes?.values || [],
          notes: preferences?.culturalPreferences?.lifestyleNotes?.notes || '',
        },
      },
      availability: normalizeAvailability(preferences?.availability || []),
      serviceDelivery: {
        inPerson: preferences?.serviceDelivery?.inPerson ?? true,
        remote: preferences?.serviceDelivery?.remote ?? false,
        preferredStartDate: preferences?.serviceDelivery?.preferredStartDate
          ? format(new Date(preferences.serviceDelivery.preferredStartDate), 'yyyy-MM-dd')
          : '',
        sessionDurationMins: preferences?.serviceDelivery?.sessionDurationMins || 60,
      },
      specialRequirements: preferences?.specialRequirements || '',
    }),
    [preferences],
  );

  const {
    handleSubmit,
    watch,
    reset,
    control,
    setValue,
    setFocus,
    formState: { errors, isDirty },
  } = useForm({
    defaultValues,
    resolver: zodResolver(preferencesSchema),
    mode: 'onBlur',
  });

  const supportCategories = watch('supportCategories') || [];
  const serviceRegions = watch('serviceRegions') || [];
  const availability = watch('availability') || [];
  const dietaryRestrictions = watch('culturalPreferences.dietaryRequirements.restrictions') || [];
  const allergies = watch('culturalPreferences.dietaryRequirements.allergyDetails') || [];
  const faithList = watch('culturalPreferences.religiousConsiderations.faith') || [];
  const observances = watch('culturalPreferences.religiousConsiderations.observances') || [];
  const habits = watch('culturalPreferences.lifestyleNotes.habits') || [];
  const interests = watch('culturalPreferences.lifestyleNotes.interests') || [];
  const valuesList = watch('culturalPreferences.lifestyleNotes.values') || [];

  useEffect(() => {
    if (preferences) reset(defaultValues);
  }, [preferences, defaultValues, reset]);

  const toggleInArray = useCallback(
    (fieldPath, item, current) => {
      const next = current.includes(item)
        ? current.filter((value) => value !== item)
        : [...current, item];
      setValue(fieldPath, next, { shouldValidate: true, shouldDirty: true });
    },
    [setValue],
  );

  const addTag = useCallback(
    (fieldPath, input, setInput, current) => {
      const next = input.trim();
      if (!next || current.includes(next)) return;
      setValue(fieldPath, [...current, next], { shouldValidate: true, shouldDirty: true });
      setInput('');
    },
    [setValue],
  );

  const removeTag = useCallback(
    (fieldPath, item, current) => {
      setValue(
        fieldPath,
        current.filter((value) => value !== item),
        { shouldValidate: true, shouldDirty: true },
      );
    },
    [setValue],
  );

  const writeAvailability = useCallback(
    (next) => {
      setValue('availability', normalizeAvailability(next), { shouldDirty: true });
    },
    [setValue],
  );

  const toggleAvailability = useCallback(
    (day, timeSlot) => {
      const current = availability;
      const dayIndex = current.findIndex((entry) => entry.day === day);
      if (dayIndex === -1) {
        writeAvailability([...current, { day, timeSlots: [timeSlot] }]);
        return;
      }
      const dayData = current[dayIndex];
      const hasSlot = dayData.timeSlots.includes(timeSlot);
      if (hasSlot) {
        writeAvailability(
          current
            .map((entry) =>
              entry.day === day
                ? { ...entry, timeSlots: entry.timeSlots.filter((slot) => slot !== timeSlot) }
                : entry,
            )
            .filter((entry) => entry.timeSlots.length > 0),
        );
      } else {
        writeAvailability(
          current.map((entry) =>
            entry.day === day
              ? { ...entry, timeSlots: [...entry.timeSlots, timeSlot] }
              : entry,
          ),
        );
      }
    },
    [availability, writeAvailability],
  );

  const toggleDayAllSlots = useCallback(
    (day) => {
      const existing = availability.find((entry) => entry.day === day);
      const allOn = existing && TIME_SLOTS.every((slot) => existing.timeSlots.includes(slot));
      if (allOn) {
        writeAvailability(availability.filter((entry) => entry.day !== day));
        return;
      }
      writeAvailability([
        ...availability.filter((entry) => entry.day !== day),
        { day, timeSlots: [...TIME_SLOTS] },
      ]);
    },
    [availability, writeAvailability],
  );

  const applyAvailabilityPreset = useCallback(
    (preset) => {
      if (preset === 'clear') {
        writeAvailability([]);
        return;
      }
      if (preset === 'weekdays') {
        writeAvailability(
          WEEKDAYS.map((day) => ({ day, timeSlots: ['morning', 'afternoon'] })),
        );
        return;
      }
      if (preset === 'weekends') {
        writeAvailability(WEEKEND_DAYS.map((day) => ({ day, timeSlots: [...TIME_SLOTS] })));
      }
    },
    [writeAvailability],
  );

  const focusFirstError = useCallback(
    (formErrors) => {
      const path = firstErrorPath(formErrors);
      if (!path) return;

      requestAnimationFrame(() => {
        const byName = document.querySelector(`[name="${path}"]`);
        const byField = document.querySelector(`[data-field="${path}"]`);
        const target = byName || byField;
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        try {
          setFocus(path, { shouldSelect: true });
        } catch {
          byName?.focus?.();
        }
        if (!byName) {
          const focusable = byField?.querySelector?.(
            'input, select, textarea, button, [contenteditable="true"]',
          );
          focusable?.focus?.();
        }
      });
    },
    [setFocus],
  );

  const onSubmit = (values) => {
    const allergyList = values.culturalPreferences?.dietaryRequirements?.allergyDetails || [];
    const nextAvailability = normalizeAvailability(values.availability || []);
    const payload = {
      ...values,
      availability: nextAvailability,
      culturalPreferences: {
        ...values.culturalPreferences,
        dietaryRequirements: {
          ...values.culturalPreferences?.dietaryRequirements,
          allergyDetails: allergyList.length ? allergyList.join(', ') : '',
        },
      },
      serviceDelivery: {
        ...values.serviceDelivery,
        preferredStartDate: values.serviceDelivery?.preferredStartDate
          ? new Date(values.serviceDelivery.preferredStartDate).toISOString()
          : undefined,
      },
    };
    update(payload, {
      onSuccess: () => reset({ ...values, availability: nextAvailability }),
    });
  };

  const clearDraftInputs = () => {
    setRegionInput('');
    setAllergyInput('');
    setFaithInput('');
    setObservanceInput('');
    setHabitInput('');
    setInterestInput('');
    setValueInput('');
  };

  if (isOrganization) {
    return (
      <ClientProfileShell
        title="Care preferences"
        description="Support needs and matching preferences for your care."
        statusBanner={
          <StatusBanner variant="info" title="Not used for organizations">
            Organizations set requirements on each job post instead of a shared preferences profile.
          </StatusBanner>
        }
      >
        <SettingsCard title="Not available for organizations">
          <div className="py-4">
            <p className="max-w-2xl text-body-sm text-fg-secondary">
              Post a job with the support categories, regions, and worker preferences that apply to that role.
            </p>
            <Button
              type="button"
              variant="primary"
              className="mt-4 cursor-pointer"
              onClick={() => navigate('/client-dashboard')}
            >
              Go to dashboard
            </Button>
          </div>
        </SettingsCard>
      </ClientProfileShell>
    );
  }

  return (
    <ClientProfileShell
      title="Care preferences"
      description="Tell us how you prefer support to be delivered so matching and scheduling stay accurate."
    >
      {isLoading ? <ProfileFormSkeleton variant="preferences" /> : null}

      {isError ? (
        <div
          className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-4 text-body-sm text-fg-error"
          role="alert"
        >
          <p>{error?.message || 'Care preferences could not be loaded.'}</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-2 cursor-pointer"
            onClick={() => refetch?.()}
          >
            Try again
          </Button>
        </div>
      ) : null}

      {!isLoading && !isError ? (
        <form
          className="flex flex-col gap-5"
          onSubmit={handleSubmit(onSubmit, focusFirstError)}
          noValidate
        >
          <SettingsCard
            title="Support categories"
            description="Required. Choose the NDIS support areas that apply to you."
            footer={
              errors.supportCategories ? (
                <p className="text-body-sm text-fg-error">{errors.supportCategories.message}</p>
              ) : null
            }
          >
            <div
              className="grid gap-2 py-4 sm:grid-cols-2 lg:grid-cols-3"
              data-field="supportCategories"
            >
              {SUPPORT_CATEGORIES.map((category) => (
                <Checkbox
                  key={category}
                  size="md"
                  checked={supportCategories.includes(category)}
                  onCheckedChange={() =>
                    toggleInArray('supportCategories', category, supportCategories)
                  }
                  label={SUPPORT_CATEGORY_LABELS[category] || category}
                />
              ))}
            </div>
          </SettingsCard>

          <SettingsCard
            title="Service regions"
            description="Required. Pick suburbs from the same WA list used for worker service areas."
          >
            <div className="flex flex-col gap-3 py-4" data-field="serviceRegions">
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <SuburbSearchField
                    label="Add region"
                    value={regionInput}
                    disabled={isUpdating}
                    placeholder="Search suburb, city or postcode"
                    onChange={setRegionInput}
                    onSelect={(label) => {
                      addTag('serviceRegions', label, setRegionInput, serviceRegions);
                    }}
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="h-12 cursor-pointer shrink-0 px-3"
                  disabled={isUpdating || !regionInput.trim()}
                  onClick={() =>
                    addTag('serviceRegions', regionInput, setRegionInput, serviceRegions)
                  }
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </Button>
              </div>
              <ChipList
                items={serviceRegions}
                onRemove={(region) => removeTag('serviceRegions', region, serviceRegions)}
                emptyLabel="No regions added yet."
              />
              {errors.serviceRegions ? (
                <p className="text-body-sm text-fg-error">{errors.serviceRegions.message}</p>
              ) : null}
            </div>
          </SettingsCard>

          <SettingsCard
            title="Worker preferences"
            description="Optional matching preferences for support workers."
          >
            <div className="grid gap-4 py-4 sm:grid-cols-2">
              <Controller
                name="workerPreferences.preferredGender"
                control={control}
                render={({ field }) => (
                  <ProfileFieldSelect
                    name={field.name}
                    label="Preferred gender"
                    value={field.value}
                    onChange={field.onChange}
                    disabled={isUpdating}
                    options={PREFERRED_WORKER_GENDER.map((gender) => ({
                      value: gender,
                      label: PREFERRED_WORKER_GENDER_LABELS[gender] || gender,
                    }))}
                  />
                )}
              />
              <Controller
                name="workerPreferences.preferredAgeGroup"
                control={control}
                render={({ field }) => (
                  <ProfileFieldSelect
                    name={field.name}
                    label="Preferred age group"
                    value={field.value}
                    onChange={field.onChange}
                    disabled={isUpdating}
                    options={PREFERRED_AGE_GROUP.map((age) => ({
                      value: age,
                      label: PREFERRED_AGE_GROUP_LABELS[age] || age,
                    }))}
                  />
                )}
              />
            </div>
            <NotesField
              name="workerPreferences.notes"
              control={control}
              label="Notes"
              placeholder="Anything else workers should know"
              disabled={isUpdating}
            />
          </SettingsCard>

          <SettingsCard
            title="Dietary requirements"
            description="Optional. Helps workers plan meals and shopping support."
          >
            <div className="grid gap-2 py-4 sm:grid-cols-2 lg:grid-cols-3">
              {DIETARY_RESTRICTIONS.map((restriction) => (
                <Checkbox
                  key={restriction}
                  size="md"
                  checked={dietaryRestrictions.includes(restriction)}
                  onCheckedChange={() =>
                    toggleInArray(
                      'culturalPreferences.dietaryRequirements.restrictions',
                      restriction,
                      dietaryRestrictions,
                    )
                  }
                  label={DIETARY_RESTRICTION_LABELS[restriction] || restriction}
                />
              ))}
            </div>
            <div className="flex flex-col gap-3 py-4">
              <TagInput
                label="Allergies"
                value={allergyInput}
                onChange={setAllergyInput}
                onAdd={() =>
                  addTag(
                    'culturalPreferences.dietaryRequirements.allergyDetails',
                    allergyInput,
                    setAllergyInput,
                    allergies,
                  )
                }
                placeholder="e.g. Peanuts"
                disabled={isUpdating}
              />
              <ChipList
                items={allergies}
                onRemove={(item) =>
                  removeTag(
                    'culturalPreferences.dietaryRequirements.allergyDetails',
                    item,
                    allergies,
                  )
                }
                emptyLabel="No allergies added."
              />
            </div>
            <NotesField
              name="culturalPreferences.dietaryRequirements.notes"
              control={control}
              label="Dietary notes"
              placeholder="Additional dietary information"
              disabled={isUpdating}
            />
          </SettingsCard>

          <SettingsCard
            title="Religious considerations"
            description="Optional. Shared with matched workers when relevant to care."
          >
            <div className="flex flex-col gap-3 py-4">
              <TagInput
                label="Faith"
                value={faithInput}
                onChange={setFaithInput}
                onAdd={() =>
                  addTag(
                    'culturalPreferences.religiousConsiderations.faith',
                    faithInput,
                    setFaithInput,
                    faithList,
                  )
                }
                placeholder="e.g. Christian"
                disabled={isUpdating}
              />
              <ChipList
                items={faithList}
                onRemove={(item) =>
                  removeTag(
                    'culturalPreferences.religiousConsiderations.faith',
                    item,
                    faithList,
                  )
                }
                emptyLabel="No faith added."
              />
            </div>
            <Controller
              name="culturalPreferences.religiousConsiderations.genderSensitivity"
              control={control}
              render={({ field }) => (
                <SettingsToggle
                  id="gender-sensitivity"
                  label="Gender sensitivity"
                  description="Prefer workers who respect gender-sensitive care."
                  checked={Boolean(field.value)}
                  onChange={field.onChange}
                  disabled={isUpdating}
                />
              )}
            />
            <div className="flex flex-col gap-3 py-4">
              <TagInput
                label="Observances"
                value={observanceInput}
                onChange={setObservanceInput}
                onAdd={() =>
                  addTag(
                    'culturalPreferences.religiousConsiderations.observances',
                    observanceInput,
                    setObservanceInput,
                    observances,
                  )
                }
                placeholder="e.g. Friday prayers, Ramadan"
                disabled={isUpdating}
              />
              <ChipList
                items={observances}
                onRemove={(item) =>
                  removeTag(
                    'culturalPreferences.religiousConsiderations.observances',
                    item,
                    observances,
                  )
                }
                emptyLabel="No observances added."
              />
            </div>
            <NotesField
              name="culturalPreferences.religiousConsiderations.notes"
              control={control}
              label="Religious notes"
              placeholder="Additional religious considerations"
              disabled={isUpdating}
            />
          </SettingsCard>

          <SettingsCard
            title="Lifestyle"
            description="Optional habits, interests, and values that help workers relate."
          >
            <div className="grid gap-5 py-4 lg:grid-cols-3">
              <div className="flex flex-col gap-3">
                <TagInput
                  label="Habits"
                  value={habitInput}
                  onChange={setHabitInput}
                  onAdd={() =>
                    addTag(
                      'culturalPreferences.lifestyleNotes.habits',
                      habitInput,
                      setHabitInput,
                      habits,
                    )
                  }
                  placeholder="e.g. Early riser"
                  disabled={isUpdating}
                />
                <ChipList
                  items={habits}
                  onRemove={(item) =>
                    removeTag('culturalPreferences.lifestyleNotes.habits', item, habits)
                  }
                  emptyLabel="No habits added."
                />
              </div>
              <div className="flex flex-col gap-3">
                <TagInput
                  label="Interests"
                  value={interestInput}
                  onChange={setInterestInput}
                  onAdd={() =>
                    addTag(
                      'culturalPreferences.lifestyleNotes.interests',
                      interestInput,
                      setInterestInput,
                      interests,
                    )
                  }
                  placeholder="e.g. Reading"
                  disabled={isUpdating}
                />
                <ChipList
                  items={interests}
                  onRemove={(item) =>
                    removeTag('culturalPreferences.lifestyleNotes.interests', item, interests)
                  }
                  emptyLabel="No interests added."
                />
              </div>
              <div className="flex flex-col gap-3">
                <TagInput
                  label="Values"
                  value={valueInput}
                  onChange={setValueInput}
                  onAdd={() =>
                    addTag(
                      'culturalPreferences.lifestyleNotes.values',
                      valueInput,
                      setValueInput,
                      valuesList,
                    )
                  }
                  placeholder="e.g. Independence"
                  disabled={isUpdating}
                />
                <ChipList
                  items={valuesList}
                  onRemove={(item) =>
                    removeTag('culturalPreferences.lifestyleNotes.values', item, valuesList)
                  }
                  emptyLabel="No values added."
                />
              </div>
            </div>
            <NotesField
              name="culturalPreferences.lifestyleNotes.notes"
              control={control}
              label="Lifestyle notes"
              placeholder="Additional lifestyle information"
              disabled={isUpdating}
            />
          </SettingsCard>

          <SettingsCard
            title="Availability"
            description="Tap slots that usually work. Multiple times per day are fine."
          >
            <div className="flex flex-wrap items-center gap-2 py-4">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isUpdating}
                onClick={() => applyAvailabilityPreset('weekdays')}
              >
                Weekdays
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isUpdating}
                onClick={() => applyAvailabilityPreset('weekends')}
              >
                Weekends
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isUpdating || availability.length === 0}
                onClick={() => applyAvailabilityPreset('clear')}
              >
                Clear
              </Button>
              <p className="text-body-sm text-fg-secondary sm:ml-auto">
                {availability.length
                  ? `${availability.reduce((n, e) => n + e.timeSlots.length, 0)} windows selected`
                  : 'No windows selected yet'}
              </p>
            </div>

            <div
              role="grid"
              aria-label="Weekly availability"
              className="overflow-x-auto border-y border-border-default"
            >
              <div
                role="row"
                className="grid min-w-[28rem] grid-cols-[5.5rem_repeat(3,minmax(0,1fr))] gap-2 border-b border-border-default py-3"
              >
                <div role="columnheader" className="text-body-sm font-medium text-fg-tertiary">
                  Day
                </div>
                {TIME_SLOTS.map((slot) => (
                  <div
                    key={slot}
                    role="columnheader"
                    className="text-center text-body-sm font-medium text-fg-primary"
                  >
                    {slotLabel(slot)}
                    <span className="mt-0.5 block font-normal text-fg-tertiary">
                      {TIME_SLOT_HINTS[slot]}
                    </span>
                  </div>
                ))}
              </div>

              <div className="divide-y divide-border-default">
                {DAYS.map((day) => {
                  const daySlots =
                    availability.find((entry) => entry.day === day)?.timeSlots || [];
                  const allOn = TIME_SLOTS.every((slot) => daySlots.includes(slot));
                  return (
                    <div
                      key={day}
                      role="row"
                      className="grid min-w-[28rem] grid-cols-[5.5rem_repeat(3,minmax(0,1fr))] items-center gap-2 py-2.5"
                    >
                      <div role="rowheader" className="min-w-0">
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => toggleDayAllSlots(day)}
                          aria-pressed={allOn}
                          title={`Toggle all slots on ${dayLabel(day)}`}
                          className={cn(
                            'rounded-sm px-1.5 py-1 text-left text-body-sm font-medium transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:opacity-50',
                            allOn
                              ? 'text-fg-brand'
                              : 'text-fg-primary hover:text-fg-brand',
                          )}
                        >
                          <span className="sm:hidden">{dayShort(day)}</span>
                          <span className="hidden sm:inline">{dayLabel(day)}</span>
                        </button>
                      </div>
                      {TIME_SLOTS.map((slot) => {
                        const on = daySlots.includes(slot);
                        return (
                          <div key={slot} role="gridcell" className="flex justify-center">
                            <button
                              type="button"
                              disabled={isUpdating}
                              aria-pressed={on}
                              aria-label={`${dayLabel(day)} ${slotLabel(slot)}`}
                              onClick={() => toggleAvailability(day, slot)}
                              className={cn(
                                'h-10 w-full max-w-[7.5rem] rounded-sm border text-body-sm font-medium transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:opacity-50',
                                on
                                  ? 'border-border-brand bg-bg-brand-solid text-fg-on-brand'
                                  : 'border-border-default bg-bg-secondary text-fg-secondary hover:border-border-strong hover:bg-bg-primary hover:text-fg-primary',
                              )}
                            >
                              {on ? 'Selected' : 'Add'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>

            {availability.length > 0 ? (
              <div className="flex flex-wrap gap-2 py-4">
                {availability.map((entry) => (
                  <Badge key={entry.day} variant="brand" size="lg" fill="outline">
                    {dayShort(entry.day)} · {entry.timeSlots.map(slotLabel).join(', ')}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="py-4 text-body-sm text-fg-secondary">
                Optional — leave blank if timing is flexible.
              </p>
            )}
          </SettingsCard>

          <SettingsCard title="Service delivery" description="How sessions should usually run.">
            <div className="grid sm:grid-cols-2 sm:divide-x sm:divide-border-default">
              <div className="sm:pr-6">
                <Controller
                  name="serviceDelivery.inPerson"
                  control={control}
                  render={({ field }) => (
                    <SettingsToggle
                      id="delivery-in-person"
                      label="In person"
                      description="Face-to-face support at an agreed location."
                      checked={Boolean(field.value)}
                      onChange={field.onChange}
                      disabled={isUpdating}
                    />
                  )}
                />
              </div>
              <div className="border-t border-border-default pt-4 sm:border-t-0 sm:pt-0 sm:pl-6">
                <Controller
                  name="serviceDelivery.remote"
                  control={control}
                  render={({ field }) => (
                    <SettingsToggle
                      id="delivery-remote"
                      label="Remote"
                      description="Phone or video sessions when suitable."
                      checked={Boolean(field.value)}
                      onChange={field.onChange}
                      disabled={isUpdating}
                    />
                  )}
                />
              </div>
            </div>
            <div className="grid items-end gap-x-6 gap-y-4 py-4 sm:grid-cols-2">
              <Controller
                name="serviceDelivery.preferredStartDate"
                control={control}
                render={({ field }) => (
                  <DateField
                    label="Preferred start date"
                    value={field.value || null}
                    onChange={(date) => {
                      if (!date) {
                        field.onChange('');
                        return;
                      }
                      field.onChange(format(date, 'yyyy-MM-dd'));
                    }}
                    size="lg"
                    disabled={isUpdating}
                  />
                )}
              />
              <Controller
                name="serviceDelivery.sessionDurationMins"
                control={control}
                render={({ field }) => {
                  const current = field.value ?? 60;
                  const options = SESSION_DURATIONS.includes(current)
                    ? SESSION_DURATIONS
                    : [...SESSION_DURATIONS, current].sort((a, b) => a - b);
                  return (
                    <ProfileFieldSelect
                      name={field.name}
                      label="Session duration"
                      value={String(current)}
                      onChange={(next) => field.onChange(Number.parseInt(next, 10))}
                      disabled={isUpdating}
                      placeholder="Select duration"
                      options={options.map((mins) => ({
                        value: String(mins),
                        label: `${mins} minutes`,
                      }))}
                    />
                  );
                }}
              />
            </div>
          </SettingsCard>

          <SettingsCard
            title="Special requirements"
            description="Anything else that should shape your care."
            footer={
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="cursor-pointer"
                  disabled={isUpdating || !isDirty}
                  onClick={() => {
                    reset(defaultValues);
                    clearDraftInputs();
                  }}
                >
                  Reset
                </Button>
                <Button
                  type="submit"
                  size="md"
                  className="cursor-pointer"
                  disabled={isUpdating || !isDirty}
                >
                  {isUpdating ? 'Saving…' : 'Save changes'}
                </Button>
              </div>
            }
          >
            <NotesField
              name="specialRequirements"
              control={control}
              placeholder="Optional notes about access needs, routines, or other care requirements"
              disabled={isUpdating}
            />
          </SettingsCard>
        </form>
      ) : null}
    </ClientProfileShell>
  );
};

export default Preferences;
