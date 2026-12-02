import { useCallback, useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format } from 'date-fns';
import { Plus, X } from 'lucide-react';
import ClientProfileShell from '../../../components/ClientComponents/ClientProfile/ClientProfileShell';
import { ProfileFormSkeleton } from '../../../components/ClientComponents/ClientProfile/ProfileFormSkeleton';
import {
  SettingsCard,
  StatusBanner,
} from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives';
import { Button } from '../../../components/ui/button/button';
import { DateField } from '../../../components/ui/fields/DateField';
import { TextField } from '../../../components/ui/fields/TextField';
import RichTextField from '../../../components/ui/rich-text/RichTextField';
import { useCarePlan } from '../../../stores/useClientProfileStore';

const NOTES_MAX = 2000;
const NOTES_EDITOR =
  '[&_.ql-container]:min-h-56 [&_.ql-editor]:!min-h-56 sm:[&_.ql-container]:min-h-72 sm:[&_.ql-editor]:!min-h-72';

const carePlanSchema = z
  .object({
    planStartDate: z.string().optional(),
    planEndDate: z.string().optional(),
    totalBudget: z.number().min(0, 'Total budget cannot be negative').optional(),
    goals: z.array(z.string().min(1)).optional(),
    notes: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.planStartDate || !data.planEndDate) return;
    const start = new Date(data.planStartDate).getTime();
    const end = new Date(data.planEndDate).getTime();
    if (Number.isNaN(start) || Number.isNaN(end)) return;
    if (end < start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'End date must be on or after start date',
        path: ['planEndDate'],
      });
    }
  });

const toDateInput = (value) => {
  if (!value) return '';
  try {
    return format(new Date(value), 'yyyy-MM-dd');
  } catch {
    return '';
  }
};

const formatMoney = (value) => {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    minimumFractionDigits: 2,
  }).format(Number(value));
};

const stripHtml = (html = '') =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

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

const SaveFooter = ({ isDirty, isUpdating, onReset }) => (
  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
    <Button
      type="button"
      variant="secondary"
      size="md"
      className="cursor-pointer"
      disabled={!isDirty || isUpdating}
      onClick={onReset}
    >
      Reset
    </Button>
    <Button
      type="submit"
      variant="primary"
      size="md"
      className="cursor-pointer"
      loading={isUpdating}
      disabled={!isDirty || isUpdating}
    >
      Save changes
    </Button>
  </div>
);

/**
 * Client care plan — inline SettingsCard editing (Preferences pattern, no drawer).
 */
const CarePlan = () => {
  const [goalInput, setGoalInput] = useState('');
  const { data: carePlan, isLoading, isError, error, update, isUpdating, refetch } = useCarePlan();

  const defaultValues = useMemo(
    () => ({
      planStartDate: toDateInput(carePlan?.planStartDate),
      planEndDate: toDateInput(carePlan?.planEndDate),
      totalBudget: carePlan?.totalBudget ?? 0,
      goals: carePlan?.goals || [],
      notes: carePlan?.notes || '',
    }),
    [carePlan],
  );

  const {
    register,
    handleSubmit,
    watch,
    reset,
    control,
    setValue,
    formState: { errors, isDirty },
  } = useForm({
    defaultValues,
    resolver: zodResolver(carePlanSchema),
    mode: 'onBlur',
  });

  const watchedGoals = watch('goals') || [];
  const watchedTotal = watch('totalBudget');

  useEffect(() => {
    if (carePlan) reset(defaultValues);
  }, [carePlan, defaultValues, reset]);

  const remainingPreview = useMemo(() => {
    if (watchedTotal == null || Number.isNaN(Number(watchedTotal))) return null;
    return Number(watchedTotal) - Number(carePlan?.usedBudget || 0);
  }, [watchedTotal, carePlan?.usedBudget]);

  const handleAddGoal = useCallback(() => {
    const next = goalInput.trim();
    if (!next || watchedGoals.includes(next)) return;
    setValue('goals', [...watchedGoals, next], { shouldValidate: true, shouldDirty: true });
    setGoalInput('');
  }, [goalInput, setValue, watchedGoals]);

  const handleReset = useCallback(() => {
    reset(defaultValues);
    setGoalInput('');
  }, [defaultValues, reset]);

  const onSubmit = useCallback(
    (values) => {
      const notesPlain = stripHtml(values.notes || '');
      update({
        planStartDate: values.planStartDate
          ? new Date(values.planStartDate).toISOString()
          : undefined,
        planEndDate: values.planEndDate
          ? new Date(values.planEndDate).toISOString()
          : undefined,
        totalBudget: values.totalBudget,
        goals: values.goals || [],
        notes: notesPlain ? values.notes : '',
      });
    },
    [update],
  );

  return (
    <ClientProfileShell
      title="Care plan"
      description="Goals, budget, and notes for your NDIS plan period."
    >
      {isLoading ? <ProfileFormSkeleton variant="carePlan" /> : null}

      {isError ? (
        <StatusBanner variant="error" title="Could not load care plan">
          <p className="text-body-sm text-fg-secondary">
            {error?.message || 'Try again later.'}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="mt-3 cursor-pointer"
            onClick={() => refetch?.()}
          >
            Retry
          </Button>
        </StatusBanner>
      ) : null}

      {!isLoading && !isError ? (
        <form className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)} noValidate>
          <SettingsCard
            title="Plan period"
            description="Active NDIS plan start and end dates."
          >
            <div className="grid gap-4 py-4 sm:grid-cols-2 sm:items-start">
              <Controller
                name="planStartDate"
                control={control}
                render={({ field }) => (
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <span className="text-body-sm font-medium text-fg-secondary">Start date</span>
                    <DateField
                      size="lg"
                      value={field.value ? new Date(field.value) : null}
                      onChange={(date) =>
                        field.onChange(date ? format(date, 'yyyy-MM-dd') : '')
                      }
                      disabled={isUpdating}
                    />
                  </div>
                )}
              />
              <Controller
                name="planEndDate"
                control={control}
                render={({ field }) => (
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <span className="text-body-sm font-medium text-fg-secondary">End date</span>
                    <DateField
                      size="lg"
                      value={field.value ? new Date(field.value) : null}
                      onChange={(date) =>
                        field.onChange(date ? format(date, 'yyyy-MM-dd') : '')
                      }
                      error={Boolean(errors.planEndDate)}
                      disabled={isUpdating}
                    />
                    {errors.planEndDate ? (
                      <span className="text-body-sm text-fg-error">
                        {errors.planEndDate.message}
                      </span>
                    ) : null}
                  </div>
                )}
              />
            </div>
          </SettingsCard>

          <SettingsCard
            title="Budget"
            description="Funding for this plan period. Used amount comes from services and is not edited here."
          >
            <div className="grid gap-4 py-4 sm:grid-cols-2 sm:items-stretch">
              <TextField
                label="Total budget (AUD)"
                type="number"
                min={0}
                step="0.01"
                size="lg"
                inputClassName="bg-bg-secondary"
                error={errors.totalBudget?.message}
                disabled={isUpdating}
                {...register('totalBudget', { valueAsNumber: true })}
              />
              <div className="flex min-w-0 flex-col justify-center gap-3 rounded-sm border border-border-default bg-bg-secondary px-4 py-3 sm:min-h-12">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-body-sm text-fg-secondary">Used</span>
                  <span className="text-body-md font-medium tabular-nums text-fg-primary">
                    {formatMoney(carePlan?.usedBudget)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-border-default pt-3">
                  <span className="text-body-sm text-fg-secondary">Remaining</span>
                  <span
                    className={`text-body-md font-medium tabular-nums ${
                      remainingPreview != null && remainingPreview < 0
                        ? 'text-fg-error'
                        : 'text-fg-primary'
                    }`}
                  >
                    {formatMoney(remainingPreview)}
                  </span>
                </div>
              </div>
            </div>
          </SettingsCard>

          <SettingsCard
            title="Goals"
            description="Outcomes you want support to help achieve."
          >
            <div className="flex flex-col gap-3 py-4">
              <TagInput
                label="Add a goal"
                value={goalInput}
                onChange={setGoalInput}
                onAdd={handleAddGoal}
                placeholder="e.g. Improve community participation"
                disabled={isUpdating}
              />
              <ChipList
                items={watchedGoals}
                emptyLabel="No goals added yet."
                onRemove={(item) =>
                  setValue(
                    'goals',
                    watchedGoals.filter((goal) => goal !== item),
                    { shouldValidate: true, shouldDirty: true },
                  )
                }
              />
            </div>
          </SettingsCard>

          <SettingsCard
            title="Notes"
            description="Context for coordinators and your care team."
            footer={
              <SaveFooter
                isDirty={isDirty}
                isUpdating={isUpdating}
                onReset={handleReset}
              />
            }
          >
            <div className="py-4">
              <Controller
                name="notes"
                control={control}
                render={({ field }) => (
                  <RichTextField
                    label="Notes"
                    value={field.value || ''}
                    onChange={field.onChange}
                    placeholder="Access needs, routines, or other care context"
                    maxLength={NOTES_MAX}
                    disabled={isUpdating}
                    editorClassName={NOTES_EDITOR}
                    showCount
                  />
                )}
              />
            </div>
          </SettingsCard>
        </form>
      ) : null}
    </ClientProfileShell>
  );
};

export default CarePlan;
