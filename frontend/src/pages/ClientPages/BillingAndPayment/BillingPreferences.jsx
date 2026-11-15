import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';
import ClientPage from '../../../components/ClientComponents/ClientPage';
import ClientBreadcrumb from '../../../components/ClientComponents/ClientBreadcrumb';
import { RecordCard, RecordRows, filterSelectClass } from '../../../components/admin/RecordCard';
import { Button } from '../../../components/ui/button/button';
import { Input } from '../../../components/ui/input/input';
import { useBilling } from '../../../stores/useClientProfileStore';
import {
  FUNDING_TYPES,
  FUNDING_TYPE_LABELS,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  AUSTRALIAN_STATES,
  AUSTRALIAN_STATE_LABELS,
} from '../../../components/ClientComponents/ClientOnboarding/constants';

const billingPreferencesSchema = z.object({
  fundingType: z.enum(FUNDING_TYPES).optional().or(z.literal('')),
  paymentMethod: z.enum(PAYMENT_METHODS).optional().or(z.literal('')),
  invoiceEmail: z.string().email('Invalid email format').optional().or(z.literal('')),
  billingAddress: z
    .object({
      street: z.string().optional(),
      suburb: z.string().optional(),
      state: z.string().optional(),
      postcode: z
        .string()
        .regex(/^\d{4,5}$/, 'Postcode must be 4 or 5 digits')
        .optional()
        .or(z.literal('')),
    })
    .optional(),
  notes: z.string().optional(),
});

/**
 * Billing preferences — Paubha + ClientPage (no MUI).
 */
const BillingPreferences = () => {
  const navigate = useNavigate();
  const [isEditMode, setIsEditMode] = useState(false);
  const { data: billingPreferences, isLoading, isError, error, update, isUpdating } = useBilling();

  useEffect(() => {
    document.title = 'Billing preferences | Client';
  }, []);

  const defaultValues = useMemo(
    () => ({
      fundingType: billingPreferences?.fundingType || '',
      paymentMethod: billingPreferences?.paymentMethod || '',
      invoiceEmail: billingPreferences?.invoiceEmail || '',
      billingAddress: {
        street: billingPreferences?.billingAddress?.street || '',
        suburb: billingPreferences?.billingAddress?.suburb || '',
        state: billingPreferences?.billingAddress?.state || '',
        postcode: billingPreferences?.billingAddress?.postcode || '',
      },
      notes: billingPreferences?.notes || '',
    }),
    [billingPreferences],
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    defaultValues,
    resolver: zodResolver(billingPreferencesSchema),
    mode: 'onBlur',
  });

  useEffect(() => {
    if (billingPreferences && !isEditMode) reset(defaultValues);
  }, [billingPreferences, isEditMode, defaultValues, reset]);

  const onSubmit = useCallback(
    (values) => {
      update(values, { onSuccess: () => setIsEditMode(false) });
    },
    [update],
  );

  return (
    <ClientPage>
      <ClientBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/client-dashboard') },
          { label: 'Billing' },
          { label: 'Preferences' },
        ]}
      />

      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-display-xs font-semibold text-fg-primary">Billing preferences</h1>
          <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
            Funding type, payment method, invoice email, and billing address.
          </p>
        </div>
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
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="cursor-pointer"
              disabled={isUpdating}
              onClick={() => {
                setIsEditMode(false);
                reset(defaultValues);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="billing-prefs-form"
              variant="primary"
              size="md"
              className="cursor-pointer"
              loading={isUpdating}
            >
              Save
            </Button>
          </div>
        )}
      </header>

      {isLoading ? (
        <p className="inline-flex items-center gap-2 text-body-sm text-fg-secondary">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Loading…
        </p>
      ) : null}

      {isError ? (
        <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
          <p className="font-medium">Could not load billing preferences</p>
          <p className="mt-1 text-body-sm">{error?.message}</p>
        </div>
      ) : null}

      {!isLoading && !isError && !isEditMode ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <RecordCard title="Payment">
            <RecordRows
              rows={[
                [
                  'Funding',
                  FUNDING_TYPE_LABELS[billingPreferences?.fundingType]
                    || billingPreferences?.fundingType
                    || '—',
                ],
                [
                  'Method',
                  PAYMENT_METHOD_LABELS[billingPreferences?.paymentMethod]
                    || billingPreferences?.paymentMethod
                    || '—',
                ],
                ['Invoice email', billingPreferences?.invoiceEmail || '—'],
              ]}
            />
          </RecordCard>
          <RecordCard title="Billing address">
            <RecordRows
              rows={[
                ['Street', billingPreferences?.billingAddress?.street || '—'],
                ['Suburb', billingPreferences?.billingAddress?.suburb || '—'],
                [
                  'State',
                  AUSTRALIAN_STATE_LABELS[billingPreferences?.billingAddress?.state]
                    || billingPreferences?.billingAddress?.state
                    || '—',
                ],
                ['Postcode', billingPreferences?.billingAddress?.postcode || '—'],
              ]}
            />
          </RecordCard>
          <RecordCard title="Notes">
            <p className="whitespace-pre-wrap text-body-md text-fg-primary">
              {billingPreferences?.notes || '—'}
            </p>
          </RecordCard>
        </div>
      ) : null}

      {!isLoading && !isError && isEditMode ? (
        <form
          id="billing-prefs-form"
          className="flex max-w-2xl flex-col gap-4"
          onSubmit={handleSubmit(onSubmit)}
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-secondary">Funding type</span>
            <select className={filterSelectClass} {...register('fundingType')}>
              <option value="">Select…</option>
              {FUNDING_TYPES.map((value) => (
                <option key={value} value={value}>
                  {FUNDING_TYPE_LABELS[value] || value}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-secondary">Payment method</span>
            <select className={filterSelectClass} {...register('paymentMethod')}>
              <option value="">Select…</option>
              {PAYMENT_METHODS.map((value) => (
                <option key={value} value={value}>
                  {PAYMENT_METHOD_LABELS[value] || value}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-secondary">Invoice email</span>
            <Input
              type="email"
              size="md"
              className="bg-bg-secondary focus-within:bg-bg-primary"
              {...register('invoiceEmail')}
            />
            {errors.invoiceEmail ? (
              <span className="text-body-sm text-fg-error">{errors.invoiceEmail.message}</span>
            ) : null}
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-secondary">Street</span>
            <Input size="md" className="bg-bg-secondary focus-within:bg-bg-primary" {...register('billingAddress.street')} />
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-body-sm font-medium text-fg-secondary">Suburb</span>
              <Input size="md" className="bg-bg-secondary focus-within:bg-bg-primary" {...register('billingAddress.suburb')} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-body-sm font-medium text-fg-secondary">State</span>
              <select className={filterSelectClass} {...register('billingAddress.state')}>
                <option value="">Select…</option>
                {AUSTRALIAN_STATES.map((value) => (
                  <option key={value} value={value}>
                    {AUSTRALIAN_STATE_LABELS[value] || value}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-body-sm font-medium text-fg-secondary">Postcode</span>
              <Input size="md" className="bg-bg-secondary focus-within:bg-bg-primary" {...register('billingAddress.postcode')} />
              {errors.billingAddress?.postcode ? (
                <span className="text-body-sm text-fg-error">{errors.billingAddress.postcode.message}</span>
              ) : null}
            </label>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-secondary">Notes</span>
            <textarea
              rows={3}
              className="w-full rounded-sm border border-border-default bg-bg-secondary px-3 py-2 text-body-sm text-fg-primary hover:border-border-strong focus-visible:border-border-brand focus-visible:bg-bg-primary focus-visible:outline-none"
              {...register('notes')}
            />
          </label>
        </form>
      ) : null}
    </ClientPage>
  );
};

export default BillingPreferences;
