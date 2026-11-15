import { useCallback, useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format } from 'date-fns';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import ClientProfileShell from '../../../components/ClientComponents/ClientProfile/ClientProfileShell';
import { RecordCard, RecordRows } from '../../../components/admin/RecordCard';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { DateField } from '../../../components/ui/fields';
import { Input } from '../../../components/ui/input/input';
import { useCarePlan } from '../../../stores/useClientProfileStore';

const carePlanSchema = z.object({
  planStartDate: z.string().optional(),
  planEndDate: z.string().optional(),
  totalBudget: z.number().min(0).optional(),
  goals: z.array(z.string().min(1)).optional(),
  notes: z.string().optional(),
});

const toDateInput = (value) => {
  if (!value) return '';
  try {
    return format(new Date(value), 'yyyy-MM-dd');
  } catch {
    return '';
  }
};

/**
 * Client care plan — Paubha + ClientProfileShell (no MUI).
 */
const CarePlan = () => {
  const [isEditMode, setIsEditMode] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const { data: carePlan, isLoading, isError, error, update, isUpdating } = useCarePlan();

  const defaultValues = useMemo(
    () => ({
      planStartDate: toDateInput(carePlan?.planStartDate),
      planEndDate: toDateInput(carePlan?.planEndDate),
      totalBudget: carePlan?.totalBudget || 0,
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
    formState: { errors },
  } = useForm({
    defaultValues,
    resolver: zodResolver(carePlanSchema),
    mode: 'onBlur',
  });

  const watchedGoals = watch('goals') || [];

  useEffect(() => {
    if (carePlan && !isEditMode) reset(defaultValues);
  }, [carePlan, isEditMode, defaultValues, reset]);

  const remainingBudget =
    carePlan?.totalBudget != null && carePlan?.usedBudget != null
      ? carePlan.totalBudget - carePlan.usedBudget
      : null;

  const onSubmit = useCallback(
    (values) => {
      update(
        {
          ...values,
          planStartDate: values.planStartDate
            ? new Date(values.planStartDate).toISOString()
            : undefined,
          planEndDate: values.planEndDate
            ? new Date(values.planEndDate).toISOString()
            : undefined,
        },
        { onSuccess: () => setIsEditMode(false) },
      );
    },
    [update],
  );

  return (
    <ClientProfileShell
      title="Care plan"
      description="Goals, budget, and notes for your NDIS plan period."
    >
      {isLoading ? (
        <p className="inline-flex items-center gap-2 text-body-sm text-fg-secondary">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Loading care plan…
        </p>
      ) : null}

      {isError ? (
        <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
          <p className="font-medium">Could not load care plan</p>
          <p className="mt-1 text-body-sm">{error?.message || 'Try again later'}</p>
        </div>
      ) : null}

      {!isLoading && !isError ? (
        <>
          <div className="mb-6 flex flex-wrap justify-end gap-2">
            {!isEditMode ? (
              <Button
                type="button"
                variant="primary"
                size="md"
                className="cursor-pointer"
                onClick={() => {
                  setIsEditMode(true);
                  reset(defaultValues);
                }}
              >
                Edit
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="cursor-pointer"
                  disabled={isUpdating}
                  onClick={() => {
                    setIsEditMode(false);
                    reset(defaultValues);
                    setGoalInput('');
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  form="care-plan-form"
                  variant="primary"
                  size="md"
                  className="cursor-pointer"
                  loading={isUpdating}
                >
                  Save
                </Button>
              </>
            )}
          </div>

          {!isEditMode ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <RecordCard title="Plan period">
                <RecordRows
                  rows={[
                    [
                      'Start',
                      carePlan?.planStartDate
                        ? format(new Date(carePlan.planStartDate), 'd MMM yyyy')
                        : '—',
                    ],
                    [
                      'End',
                      carePlan?.planEndDate
                        ? format(new Date(carePlan.planEndDate), 'd MMM yyyy')
                        : '—',
                    ],
                  ]}
                />
              </RecordCard>
              <RecordCard title="Budget">
                <RecordRows
                  rows={[
                    [
                      'Total',
                      carePlan?.totalBudget != null
                        ? `$${Number(carePlan.totalBudget).toFixed(2)}`
                        : '—',
                    ],
                    [
                      'Used',
                      carePlan?.usedBudget != null
                        ? `$${Number(carePlan.usedBudget).toFixed(2)}`
                        : '—',
                    ],
                    [
                      'Remaining',
                      remainingBudget != null ? `$${remainingBudget.toFixed(2)}` : '—',
                    ],
                  ]}
                />
              </RecordCard>
              <RecordCard title="Goals">
                {(carePlan?.goals || []).length ? (
                  <ul className="flex flex-wrap gap-2">
                    {carePlan.goals.map((goal) => (
                      <li key={goal}>
                        <Badge variant="brand" size="lg">{goal}</Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-body-sm text-fg-secondary">No goals yet.</p>
                )}
              </RecordCard>
              <RecordCard title="Notes">
                <p className="whitespace-pre-wrap text-body-md text-fg-primary">
                  {carePlan?.notes || '—'}
                </p>
              </RecordCard>
            </div>
          ) : (
            <form
              id="care-plan-form"
              className="flex max-w-2xl flex-col gap-4"
              onSubmit={handleSubmit(onSubmit)}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Controller
                  name="planStartDate"
                  control={control}
                  render={({ field }) => (
                    <div>
                      <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">
                        Start date
                      </span>
                      <DateField
                        size="md"
                        value={field.value ? new Date(field.value) : null}
                        onChange={(date) =>
                          field.onChange(date ? format(date, 'yyyy-MM-dd') : '')
                        }
                      />
                    </div>
                  )}
                />
                <Controller
                  name="planEndDate"
                  control={control}
                  render={({ field }) => (
                    <div>
                      <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">
                        End date
                      </span>
                      <DateField
                        size="md"
                        value={field.value ? new Date(field.value) : null}
                        onChange={(date) =>
                          field.onChange(date ? format(date, 'yyyy-MM-dd') : '')
                        }
                      />
                    </div>
                  )}
                />
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="text-body-sm font-medium text-fg-secondary">Total budget</span>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  size="md"
                  className="bg-bg-secondary focus-within:bg-bg-primary"
                  {...register('totalBudget', { valueAsNumber: true })}
                />
                {errors.totalBudget ? (
                  <span className="text-body-sm text-fg-error">{errors.totalBudget.message}</span>
                ) : null}
              </label>
              <div className="flex flex-col gap-2">
                <span className="text-body-sm font-medium text-fg-secondary">Goals</span>
                <div className="flex gap-2">
                  <Input
                    size="md"
                    value={goalInput}
                    onChange={(event) => setGoalInput(event.target.value)}
                    placeholder="Add a goal"
                    className="flex-1 bg-bg-secondary focus-within:bg-bg-primary"
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        const next = goalInput.trim();
                        if (next && !watchedGoals.includes(next)) {
                          setValue('goals', [...watchedGoals, next], { shouldValidate: true });
                          setGoalInput('');
                        }
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    className="cursor-pointer"
                    onClick={() => {
                      const next = goalInput.trim();
                      if (next && !watchedGoals.includes(next)) {
                        setValue('goals', [...watchedGoals, next], { shouldValidate: true });
                        setGoalInput('');
                      }
                    }}
                  >
                    <Plus className="h-4 w-4" aria-hidden />
                    Add
                  </Button>
                </div>
                <ul className="flex flex-wrap gap-2">
                  {watchedGoals.map((goal) => (
                    <li key={goal}>
                      <button
                        type="button"
                        className="inline-flex cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-secondary px-2 py-1 text-body-sm text-fg-primary hover:bg-bg-tertiary"
                        onClick={() =>
                          setValue(
                            'goals',
                            watchedGoals.filter((g) => g !== goal),
                            { shouldValidate: true },
                          )
                        }
                      >
                        {goal}
                        <Trash2 className="h-3.5 w-3.5 text-fg-tertiary" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="text-body-sm font-medium text-fg-secondary">Notes</span>
                <textarea
                  rows={4}
                  className="w-full rounded-sm border border-border-default bg-bg-secondary px-3 py-2 text-body-sm text-fg-primary hover:border-border-strong focus-visible:border-border-brand focus-visible:bg-bg-primary focus-visible:outline-none"
                  {...register('notes')}
                />
              </label>
            </form>
          )}
        </>
      ) : null}
    </ClientProfileShell>
  );
};

export default CarePlan;
