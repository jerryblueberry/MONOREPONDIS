/**
 * Client basic information — Step 1 of onboarding.
 * Tailwind + Paubha fields (aligned with worker onboarding forms).
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Building2,
  ChevronDown,
  Info,
  LocateFixed,
  Pencil,
  Save,
  User,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Button } from '../../ui/button/button';
import { Badge } from '../../ui/badge';
import { TextField } from '../../ui/fields';
import {
  PhoneNumberField,
  splitStoredPhone,
  toE164,
} from '../../ui/fields/PhoneField';
import {
  SelectContentV2,
  SelectItem,
  SelectTriggerV2,
  SelectV2,
  SelectValue,
} from '../../ui/select/select';
import { useAuth } from '../../../context/AuthContext';
import {
  useBasicInformationMutation,
  useClientOnboardingQuery,
  useClientOnboardingStore,
} from '../../../stores/useClientOnboardingStore';
import { isValidAuPhone } from '../../../utils/phone';
import { formatApiError } from '../../../utils/errorFormatter';
import { cn } from '../../../lib/cn';
import {
  AUSTRALIAN_STATES,
  AUSTRALIAN_STATE_LABELS,
} from './constants';

const ACCOUNT_TYPES = [
  { value: 'individual', label: 'Individual client' },
  { value: 'organization', label: 'Organization / care provider' },
];

const AU_STATE_SET = new Set(AUSTRALIAN_STATES);

const normalizeAuState = (raw) => {
  const value = String(raw || '').trim();
  if (!value) return '';
  const upper = value.toUpperCase();
  if (AU_STATE_SET.has(upper)) return upper;
  const byLabel = Object.entries(AUSTRALIAN_STATE_LABELS).find(
    ([, label]) => label.toLowerCase() === value.toLowerCase(),
  );
  return byLabel?.[0] || '';
};

const australianPhoneSchema = z
  .string()
  .optional()
  .refine(
    (val) => {
      if (!val || val.trim() === '') return true;
      return isValidAuPhone(val);
    },
    {
      message:
        'Enter a valid Australian number (+61 followed by 9 digits)',
    },
  );

/** Mirrors backend basicInformationSchema + addressSchema (AU postcode / state). */
const clientProfileSchema = z
  .object({
    accountType: z.enum(['individual', 'organization'], {
      errorMap: () => ({ message: 'Account type must be individual or organization' }),
    }),
    organizationName: z.string().trim().optional(),
    abn: z.string().trim().optional(),
    ndisNumber: z.string().trim().optional(),
    address: z.object({
      street: z.string().trim().min(1, 'Street address is required'),
      suburb: z.string().trim().min(1, 'Suburb is required'),
      state: z
        .string()
        .trim()
        .min(1, 'State is required')
        .refine((val) => AU_STATE_SET.has(val.toUpperCase()), {
          message: 'Select an Australian state or territory',
        }),
      postcode: z
        .string()
        .trim()
        .min(1, 'Postcode is required')
        .refine((val) => /^\d{4}$/.test(val), {
          message: 'Postcode must be 4 digits (e.g. 6000)',
        }),
      coordinates: z.array(z.number()).length(2).optional(),
    }),
    emergencyContact: z.object({
      name: z.string().trim().optional(),
      phone: australianPhoneSchema,
    }),
  })
  .superRefine((data, ctx) => {
    if (data.accountType === 'organization') {
      if (!data.organizationName || data.organizationName.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Organization name is required for organization accounts',
          path: ['organizationName'],
        });
      }
      if (!data.abn || data.abn.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'ABN is required for organization accounts',
          path: ['abn'],
        });
      } else if (!/^\d{11}$/.test(data.abn.replace(/\s/g, ''))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'ABN must be 11 digits',
          path: ['abn'],
        });
      }
    }
  });

const SegmentedMethod = ({ value, onChange }) => (
  <div
    role="group"
    aria-label="How to enter your address"
    className="grid grid-cols-2 gap-1.5 rounded-md border border-border-brand/40 bg-bg-brand-subtle p-1.5 shadow-[inset_0_1px_0_0_var(--border-default)]"
  >
    {[
      { id: 'manual', label: 'Type address', Icon: Pencil },
      { id: 'geolocation', label: 'Use GPS', Icon: LocateFixed },
    ].map(({ id, label, Icon }) => {
      const selected = value === id;
      return (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          className={cn(
            'inline-flex cursor-pointer items-center justify-center gap-2 rounded-sm px-3 py-3 text-body-sm font-medium transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
            selected
              ? 'bg-bg-brand-solid text-fg-on-brand shadow-sm'
              : 'bg-bg-primary/70 text-fg-secondary hover:bg-bg-primary hover:text-fg-primary',
          )}
          aria-pressed={selected}
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          {label}
        </button>
      );
    })}
  </div>
);

export default function ClientProfile() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: onboardingData } = useClientOnboardingQuery();
  const profile = onboardingData?.data?.profile || null;
  const { mutate: saveBasicInfo, isPending: isSaving } = useBasicInformationMutation();
  const onboarding = useClientOnboardingStore((state) => state.onboarding);

  const defaultValues = useMemo(
    () => ({
      accountType: profile?.accountType || 'individual',
      organizationName: profile?.organizationName || '',
      abn: profile?.abn || '',
      ndisNumber: profile?.ndisNumber || '',
      address: {
        street: profile?.address?.street || '',
        suburb: profile?.address?.suburb || '',
        state: normalizeAuState(profile?.address?.state),
        postcode: String(profile?.address?.postcode || '').replace(/\D/g, '').slice(0, 4),
      },
      emergencyContact: {
        name: profile?.emergencyContact?.name || '',
        phone: profile?.emergencyContact?.phone || '',
      },
    }),
    [profile],
  );

  const {
    register,
    handleSubmit,
    watch,
    reset,
    control,
    formState: { errors },
    setValue,
  } = useForm({
    defaultValues,
    resolver: zodResolver(clientProfileSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
  });

  const accountType = watch('accountType');
  const [addressMethod, setAddressMethod] = useState('manual');
  const [optionalOpen, setOptionalOpen] = useState(() =>
    Boolean(profile?.ndisNumber || profile?.emergencyContact?.name || profile?.emergencyContact?.phone),
  );
  const [phoneCountry, setPhoneCountry] = useState(
    () => splitStoredPhone(profile?.emergencyContact?.phone).country,
  );
  const [location, setLocation] = useState({
    coordinates: profile?.address?.coordinates || null,
    isLocating: false,
    addressInfo: null,
  });

  const profileId = profile?._id || profile?.id || null;
  useEffect(() => {
    if (!profileId) return;
    reset(defaultValues);
    setAddressMethod('manual');
    setOptionalOpen(
      Boolean(profile?.ndisNumber || profile?.emergencyContact?.name || profile?.emergencyContact?.phone),
    );
    setLocation({
      coordinates: profile?.address?.coordinates || null,
      isLocating: false,
      addressInfo: null,
    });
    // Only re-hydrate when the saved profile identity changes — not on every query object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, reset]);

  const fetchAddressFromCoordinates = async (latitude, longitude) => {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
      { headers: { 'User-Agent': 'AecusCare/1.0' } },
    );
    if (!response.ok) throw new Error('Failed to fetch address');
    const data = await response.json();
    if (!data?.address) throw new Error('No address data found');

    const addressData = data.address;
    const street =
      data.display_name?.split(',')[0]?.trim() || addressData.road || addressData.street || '';
    const suburb =
      addressData.city_district ||
      addressData.town ||
      addressData.municipality ||
      addressData.suburb ||
      '';
    const state = normalizeAuState(
      addressData['ISO3166-2-lvl4']?.replace(/^AU-/, '') ||
        addressData.state_code ||
        addressData.state ||
        '',
    );
    const postcode = String(addressData.postcode || addressData.postal_code || '')
      .replace(/\D/g, '')
      .slice(0, 4);

    if (street) setValue('address.street', street, { shouldValidate: true });
    if (suburb) setValue('address.suburb', suburb, { shouldValidate: true });
    if (state) setValue('address.state', state, { shouldValidate: true });
    if (postcode) setValue('address.postcode', postcode, { shouldValidate: true });

    return {
      street,
      suburb,
      state,
      postcode,
      displayName: data.display_name || '',
    };
  };

  const handleGetCurrentLocation = async () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser');
      return;
    }

    setLocation((prev) => ({ ...prev, isLocating: true }));

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { longitude, latitude } = position.coords;
          const coordinates = [longitude, latitude];
          toast.loading('Fetching address details…', { id: 'geolocation' });
          const addressInfo = await fetchAddressFromCoordinates(latitude, longitude);
          setLocation({ coordinates, isLocating: false, addressInfo });
          setValue('address.coordinates', coordinates, { shouldValidate: false });
          toast.success(
            `Address found: ${addressInfo.displayName || addressInfo.suburb || 'Location captured'}`,
            { id: 'geolocation' },
          );
        } catch {
          const { longitude, latitude } = position.coords;
          const coordinates = [longitude, latitude];
          setLocation({ coordinates, isLocating: false, addressInfo: null });
          setValue('address.coordinates', coordinates, { shouldValidate: false });
          toast.error('Location captured but could not fetch address details', {
            id: 'geolocation',
          });
        }
      },
      () => {
        setLocation((prev) => ({ ...prev, isLocating: false }));
        toast.error('Unable to get your location. Please use manual entry.', {
          id: 'geolocation',
        });
        setAddressMethod('manual');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  const organizationNameWatched = watch('organizationName');
  const abnWatched = watch('abn');
  const streetWatched = watch('address.street');
  const suburbWatched = watch('address.suburb');
  const stateWatched = watch('address.state');
  const postcodeWatched = watch('address.postcode');

  const missingFields = useMemo(() => {
    const isOrg = accountType === 'organization';
    const items = [
      { label: 'Street', done: Boolean(String(streetWatched || '').trim()) },
      { label: 'Suburb', done: Boolean(String(suburbWatched || '').trim()) },
      {
        label: 'State',
        done: AU_STATE_SET.has(String(stateWatched || '').trim().toUpperCase()),
      },
      {
        label: 'Postcode',
        done: /^\d{4}$/.test(String(postcodeWatched || '').trim()),
      },
    ];
    if (isOrg) {
      items.unshift(
        { label: 'Organisation', done: Boolean(String(organizationNameWatched || '').trim()) },
        {
          label: 'ABN',
          done: /^\d{11}$/.test(String(abnWatched || '').replace(/\s/g, '')),
        },
      );
    }
    return items.filter((i) => !i.done).map((i) => i.label);
  }, [
    accountType,
    organizationNameWatched,
    abnWatched,
    streetWatched,
    suburbWatched,
    stateWatched,
    postcodeWatched,
  ]);

  const scrollToFirstError = () => {
    requestAnimationFrame(() => {
      const el = document.querySelector('[aria-invalid="true"], [data-invalid="true"]');
      el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    });
  };

  const onSubmit = (values) => {
    if (values.accountType === 'individual') {
      values.organizationName = undefined;
      values.abn = undefined;
    }

    const prune = (obj) => {
      if (!obj || typeof obj !== 'object') return obj;
      const out = Array.isArray(obj) ? [] : {};
      Object.keys(obj).forEach((k) => {
        const v = obj[k];
        if (v === '' || v === null) return;
        if (typeof v === 'object') {
          const n = prune(v);
          if (
            n &&
            ((Array.isArray(n) && n.length) || (!Array.isArray(n) && Object.keys(n).length))
          ) {
            out[k] = n;
          }
        } else {
          out[k] = v;
        }
      });
      return out;
    };

    const addressData = {
      street: String(values.address?.street || '').trim(),
      suburb: String(values.address?.suburb || '').trim(),
      state: normalizeAuState(values.address?.state),
      postcode: String(values.address?.postcode || '').replace(/\D/g, '').slice(0, 4),
    };
    if (location.coordinates && addressMethod === 'geolocation') {
      addressData.coordinates = location.coordinates;
    }

    const cleanedPayload = prune({ ...values, address: addressData });

    saveBasicInfo(cleanedPayload, {
      onSuccess: (data) => {
        const isBasicInfoComplete =
          data?.data?.onboardingComplete === true ||
          data?.data?.isBasicInfoComplete === true ||
          data?.data?.profileCompletion?.completedSections?.basicInformation === true;
        const wasAutoSubmitted = data?.data?.wasAutoSubmitted === true;

        let successMessage = 'Basic information saved successfully!';
        if (isBasicInfoComplete && wasAutoSubmitted) {
          successMessage = 'Profile completed and submitted for admin review.';
        } else if (isBasicInfoComplete) {
          successMessage = 'Basic information complete. Your profile is ready.';
        }

        toast.success(successMessage, { id: 'profile-save-success', duration: 4000 });

        if (isBasicInfoComplete) {
          setTimeout(() => {
            navigate('/client-dashboard', { replace: true });
          }, 1500);
        }
      },
      onError: (error) => {
        toast.error(formatApiError(error) || 'Unable to save your profile. Please try again.', {
          duration: 6000,
          id: 'profile-save-error',
          style: { maxWidth: '500px', whiteSpace: 'pre-line' },
        });
      },
    });
  };

  const isStepComplete =
    profile?.profileCompleteness?.completedSteps?.basicInformation ||
    onboarding?.isBasicInfoComplete;

  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Your account';

  return (
    <form
      onSubmit={handleSubmit(onSubmit, scrollToFirstError)}
      noValidate
      className="flex w-full min-w-0 flex-col"
    >
      <div className="rounded-md border border-border-default bg-bg-primary">
        <div className="border-b border-border-default px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-body-md font-medium text-fg-primary">{displayName}</p>
              {isStepComplete ? (
                <Badge size="lg" variant="success">Complete</Badge>
              ) : (
                <Badge size="lg" variant="brand" fill="subtle">In progress</Badge>
              )}
            </div>
            <p className="mt-0.5 truncate text-body-sm text-fg-secondary">{user?.email}</p>
          </div>
        </div>

        <div className="flex gap-2.5 border-b border-border-default bg-bg-secondary px-4 py-3 sm:px-5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-fg-brand" aria-hidden="true" />
          <p className="text-body-sm text-fg-secondary">
            <span className="font-medium text-fg-primary">Quick start. </span>
            NDIS number and emergency contact are optional and can be added later.
          </p>
        </div>

        <div className="flex min-w-0 flex-col divide-y divide-border-default">
          <section className="px-4 py-5 sm:px-5" aria-labelledby="account-heading">
            <h2 id="account-heading" className="mb-3 text-body-md font-medium text-fg-primary">
              Account
            </h2>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="accountType" className="text-body-sm font-medium text-fg-primary">
                  Account type
                  <span className="text-fg-error" aria-hidden="true"> *</span>
                </label>
                <Controller
                  name="accountType"
                  control={control}
                  render={({ field }) => (
                    <SelectV2 value={field.value} onValueChange={field.onChange}>
                      <SelectTriggerV2 id="accountType" className="w-full cursor-pointer">
                        <SelectValue placeholder="Select account type" />
                      </SelectTriggerV2>
                      <SelectContentV2>
                        {ACCOUNT_TYPES.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            <span className="inline-flex items-center gap-2">
                              {opt.value === 'individual' ? (
                                <User className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <Building2 className="h-4 w-4" aria-hidden="true" />
                              )}
                              {opt.label}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContentV2>
                    </SelectV2>
                  )}
                />
              </div>

              {accountType === 'organization' ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    label="Organization name"
                    required
                    placeholder="Legal organization name"
                    error={errors.organizationName?.message}
                    {...register('organizationName')}
                  />
                  <TextField
                    label="ABN"
                    required
                    placeholder="11 digits"
                    error={errors.abn?.message}
                    {...register('abn')}
                  />
                </div>
              ) : null}
            </div>
          </section>

          <section className="px-4 py-5 sm:px-5" aria-labelledby="address-heading">
            <h2 id="address-heading" className="mb-3 text-body-md font-medium text-fg-primary">
              Service address
            </h2>

            <SegmentedMethod value={addressMethod} onChange={setAddressMethod} />

            {addressMethod === 'geolocation' ? (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  className="w-full cursor-pointer sm:w-auto"
                  loading={location.isLocating}
                  leadingIcon={<LocateFixed className="h-4 w-4" aria-hidden="true" />}
                  onClick={handleGetCurrentLocation}
                >
                  {location.isLocating
                    ? 'Detecting…'
                    : location.coordinates
                      ? 'Refresh GPS'
                      : 'Detect my location'}
                </Button>
                {location.addressInfo?.displayName ? (
                  <p className="min-w-0 flex-1 truncate text-body-sm text-fg-secondary">
                    {location.addressInfo.displayName}
                  </p>
                ) : (
                  <p className="text-body-sm text-fg-tertiary">
                    We fill the fields below from your location — you can edit them.
                  </p>
                )}
              </div>
            ) : null}

            <div className="mt-3 flex flex-col gap-3">
              <TextField
                label="Street address"
                required
                autoComplete="street-address"
                placeholder="123 Main Street"
                error={errors.address?.street?.message}
                {...register('address.street')}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                <div className="sm:col-span-3">
                  <TextField
                    label="Suburb / city"
                    required
                    autoComplete="address-level2"
                    placeholder="Perth"
                    error={errors.address?.suburb?.message}
                    {...register('address.suburb')}
                  />
                </div>
                <div className="sm:col-span-1">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="address-state" className="text-body-sm font-medium text-fg-primary">
                      State
                      <span className="text-fg-error" aria-hidden="true"> *</span>
                    </label>
                    <Controller
                      name="address.state"
                      control={control}
                      render={({ field }) => (
                        <SelectV2
                          value={field.value || undefined}
                          onValueChange={(value) => field.onChange(value)}
                        >
                          <SelectTriggerV2
                            id="address-state"
                            className="w-full cursor-pointer"
                            aria-invalid={Boolean(errors.address?.state) || undefined}
                          >
                            <SelectValue placeholder="State" />
                          </SelectTriggerV2>
                          <SelectContentV2>
                            {AUSTRALIAN_STATES.map((code) => (
                              <SelectItem key={code} value={code}>
                                {code} — {AUSTRALIAN_STATE_LABELS[code]}
                              </SelectItem>
                            ))}
                          </SelectContentV2>
                        </SelectV2>
                      )}
                    />
                    {errors.address?.state?.message ? (
                      <p className="text-body-sm font-medium text-fg-error">
                        {errors.address.state.message}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <Controller
                    name="address.postcode"
                    control={control}
                    render={({ field: { onChange, value, onBlur }, fieldState: { error } }) => (
                      <TextField
                        label="Postcode"
                        required
                        autoComplete="postal-code"
                        inputMode="numeric"
                        placeholder="6000"
                        value={value || ''}
                        maxLength={4}
                        onBlur={onBlur}
                        onChange={(e) => {
                          onChange(e.target.value.replace(/\D/g, '').slice(0, 4));
                        }}
                        error={error?.message}
                      />
                    )}
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="px-4 py-5 sm:px-5" aria-labelledby="optional-heading">
            <button
              type="button"
              className="flex w-full cursor-pointer items-center justify-between gap-3 text-left"
              onClick={() => setOptionalOpen((o) => !o)}
              aria-expanded={optionalOpen}
            >
              <span>
                <span id="optional-heading" className="block text-body-md font-medium text-fg-primary">
                  Additional information
                </span>
                <span className="mt-0.5 block text-body-sm text-fg-secondary">
                  Optional · NDIS number & emergency contact
                </span>
              </span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 shrink-0 text-fg-secondary transition-transform',
                  optionalOpen && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </button>

            {optionalOpen ? (
              <div className="mt-4 flex flex-col gap-3">
                <TextField
                  label="NDIS number"
                  placeholder="Participant number"
                  {...register('ndisNumber')}
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <TextField
                    label="Emergency contact name"
                    placeholder="Full name"
                    {...register('emergencyContact.name')}
                  />
                  <Controller
                    name="emergencyContact.phone"
                    control={control}
                    render={({ field: { onChange, value, onBlur }, fieldState: { error } }) => {
                      const split = splitStoredPhone(value, phoneCountry);
                      return (
                        <PhoneNumberField
                          label="Emergency contact phone"
                          required={false}
                          country={split.country}
                          value={split.national}
                          onCountryChange={setPhoneCountry}
                          onValueChange={(national) => {
                            const e164 = toE164(phoneCountry, national);
                            onChange(e164 || national || '');
                          }}
                          onBlur={onBlur}
                          error={
                            error?.message ||
                            (!!value && phoneCountry === 'AU' && !isValidAuPhone(value)
                              ? 'Enter a valid phone number'
                              : undefined)
                          }
                        />
                      );
                    }}
                  />
                </div>
              </div>
            ) : null}
          </section>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border-default bg-bg-primary/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm supports-[backdrop-filter]:bg-bg-primary/90 sm:px-6">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-body-sm text-fg-secondary" aria-live="polite">
            {missingFields.length === 0
              ? 'Ready to save — all required fields are filled.'
              : `Still needed: ${missingFields.join(', ')}`}
          </p>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full cursor-pointer sm:w-auto sm:shrink-0"
            loading={isSaving}
            disabled={isSaving}
            leadingIcon={<Save className="h-4 w-4" aria-hidden="true" />}
          >
            {isSaving ? 'Saving…' : 'Save & continue'}
          </Button>
        </div>
      </div>
    </form>
  );
}
