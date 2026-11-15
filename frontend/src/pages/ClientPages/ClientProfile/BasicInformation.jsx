import { useCallback, useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'react-hot-toast';
import { Check, LocateFixed, MapPin, Pencil } from 'lucide-react';
import ClientProfileShell from '../../../components/ClientComponents/ClientProfile/ClientProfileShell';
import { ProfileFormSkeleton } from '../../../components/ClientComponents/ClientProfile/ProfileFormSkeleton';
import {
  ProfileFieldSelect,
  SettingsCard,
  StatusBanner,
} from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives';
import {
  AUSTRALIAN_STATE_LABELS,
  AUSTRALIAN_STATES,
} from '../../../components/ClientComponents/ClientOnboarding/constants';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { TextField } from '../../../components/ui/fields/TextField';
import { SuburbSearchField } from '../../../components/ui/fields/SuburbSearchField';
import {
  PhoneNumberField,
  splitStoredPhone,
  toE164,
} from '../../../components/ui/fields/PhoneField';
import { useBasicInfo, useClientProfile } from '../../../stores/useClientProfileStore';
import { formatApiError } from '../../../utils/errorFormatter';
import { isValidAuPhone, toE164Au } from '../../../utils/phone';
import { cn } from '../../../lib/cn';

const AU_PHONE_ERROR = 'Enter a valid Australian number (+61 followed by 9 digits)';

const validateAuPhoneOptional = (national) => {
  const trimmed = String(national || '').trim();
  if (!trimmed) return undefined;
  const e164 = toE164('AU', trimmed) || toE164Au(trimmed);
  if (!e164 || !isValidAuPhone(e164)) return AU_PHONE_ERROR;
  return undefined;
};

const ACCOUNT_TYPES = [
  { value: 'individual', label: 'Individual client' },
  { value: 'organization', label: 'Organization / care provider' },
];

const STATUS_BADGE = {
  draft: 'gray',
  unverified: 'warning',
  submitted: 'warning',
  rejected: 'error',
  verified: 'success',
  active: 'success',
  suspended: 'error',
};

const STATE_NAME_TO_CODE = Object.fromEntries(
  Object.entries(AUSTRALIAN_STATE_LABELS).map(([code, label]) => [label.toLowerCase(), code]),
);

const normalizeState = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const upper = raw.toUpperCase();
  if (AUSTRALIAN_STATES.includes(upper)) return upper;
  return STATE_NAME_TO_CODE[raw.toLowerCase()] || raw;
};

const clientProfileSchema = z
  .object({
    accountType: z.enum(['individual', 'organization']),
    organizationName: z.string().optional(),
    abn: z.string().optional(),
    ndisNumber: z.string().optional(),
    address: z.object({
      street: z.string().min(1, 'Street address is required'),
      suburb: z.string().min(1, 'Suburb is required'),
      state: z.string().min(1, 'State is required').max(50, 'State name is too long'),
      postcode: z
        .string()
        .min(1, 'Postcode is required')
        .refine((val) => /^\d{4,5}$/.test(val.trim()), {
          message: 'Postcode must be 4–5 digits',
        }),
      coordinates: z.array(z.number()).length(2).optional(),
    }),
    emergencyContact: z.object({
      name: z.string().optional(),
      phone: z.string().optional(),
    }),
  })
  .superRefine((data, ctx) => {
    if (data.accountType === 'organization') {
      if (!data.organizationName?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Organization name is required',
          path: ['organizationName'],
        });
      }
      if (!data.abn?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'ABN is required for organizations',
          path: ['abn'],
        });
      }
    }
  });

const MethodCard = ({ selected, onSelect, icon: Icon, title, description }) => (
  <button
    type="button"
    onClick={onSelect}
    className={cn(
      'flex w-full cursor-pointer items-center gap-3 rounded-sm border px-3 py-2.5 text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
      selected
        ? 'border-border-brand bg-bg-brand-subtle'
        : 'border-border-default bg-bg-secondary hover:border-border-strong',
    )}
    aria-pressed={selected}
  >
    <span
      className={cn(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm',
        selected ? 'bg-bg-brand-solid text-fg-on-brand' : 'bg-bg-primary text-fg-brand',
      )}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-body-sm font-medium text-fg-primary">{title}</span>
      <span className="mt-0.5 block text-body-sm text-fg-secondary">{description}</span>
    </span>
    {selected ? <Check className="h-4 w-4 shrink-0 text-fg-brand" aria-hidden="true" /> : null}
  </button>
);

const BasicInformation = () => {
  const { data: basicInfo, isLoading, isError, error, update, isUpdating, refetch } = useBasicInfo();
  const { data: fullProfile } = useClientProfile();

  const profileStatus = fullProfile?.status || basicInfo?.status || 'draft';
  const canEditRestrictedFields = ['draft', 'unverified', 'rejected'].includes(profileStatus);

  const [addressMethod, setAddressMethod] = useState('manual');
  const [location, setLocation] = useState({
    coordinates: null,
    isLocating: false,
    addressInfo: null,
  });
  const [phoneNational, setPhoneNational] = useState('');
  const [phoneError, setPhoneError] = useState(undefined);

  const defaultValues = useMemo(
    () => ({
      accountType: basicInfo?.accountType || 'individual',
      organizationName: basicInfo?.organizationName || '',
      abn: basicInfo?.abn || '',
      ndisNumber: basicInfo?.ndisNumber || '',
      address: {
        street: basicInfo?.address?.street || '',
        suburb: basicInfo?.address?.suburb || '',
        state: normalizeState(basicInfo?.address?.state || ''),
        postcode: basicInfo?.address?.postcode || '',
      },
      emergencyContact: {
        name: basicInfo?.emergencyContact?.name || '',
        phone: basicInfo?.emergencyContact?.phone || '',
      },
    }),
    [basicInfo],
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
    resolver: zodResolver(clientProfileSchema),
    mode: 'onBlur',
  });

  const accountType = watch('accountType');

  useEffect(() => {
    if (!basicInfo) return;
    reset(defaultValues);
    if (basicInfo.address?.coordinates?.length === 2) {
      setAddressMethod('geolocation');
      setLocation({
        coordinates: basicInfo.address.coordinates,
        isLocating: false,
        addressInfo: null,
      });
    } else {
      setAddressMethod('manual');
      setLocation({ coordinates: null, isLocating: false, addressInfo: null });
    }
    const stored = splitStoredPhone(basicInfo.emergencyContact?.phone || '', 'AU');
    setPhoneNational(stored.national || '');
    setPhoneError(undefined);
  }, [basicInfo, defaultValues, reset]);

  const fetchAddressFromCoordinates = useCallback(
    async (latitude, longitude) => {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
        { headers: { 'User-Agent': 'AecusCare/1.0' } },
      );
      if (!response.ok) throw new Error('Failed to fetch address');
      const data = await response.json();
      if (!data?.address) throw new Error('No address data found');

      const addressData = data.address;
      const street =
        data.display_name?.split(',')[0]?.trim() ||
        addressData.road ||
        addressData.street ||
        '';
      const suburb =
        addressData.city_district ||
        addressData.town ||
        addressData.municipality ||
        addressData.suburb ||
        '';
      const state = normalizeState(
        addressData.state || addressData.county || addressData.region || '',
      );
      const postcode = String(addressData.postcode || addressData.postal_code || '')
        .replace(/\D/g, '')
        .slice(0, 5);

      if (street) setValue('address.street', street, { shouldValidate: true, shouldDirty: true });
      if (suburb) setValue('address.suburb', suburb, { shouldValidate: true, shouldDirty: true });
      if (state) setValue('address.state', state, { shouldValidate: true, shouldDirty: true });
      if (postcode) setValue('address.postcode', postcode, { shouldValidate: true, shouldDirty: true });

      return {
        street,
        suburb,
        state,
        postcode,
        displayName: data.display_name || '',
      };
    },
    [setValue],
  );

  const handleGetCurrentLocation = useCallback(async () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser');
      return;
    }

    setLocation((prev) => ({ ...prev, isLocating: true }));

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { longitude, latitude } = position.coords;
        const coordinates = [longitude, latitude];
        try {
          toast.loading('Fetching address details…', { id: 'geolocation' });
          const addressInfo = await fetchAddressFromCoordinates(latitude, longitude);
          setLocation({ coordinates, isLocating: false, addressInfo });
          setValue('address.coordinates', coordinates, { shouldDirty: true });
          toast.success(
            `Address found: ${addressInfo.displayName || addressInfo.suburb || 'Location captured'}`,
            { id: 'geolocation' },
          );
        } catch {
          setLocation({ coordinates, isLocating: false, addressInfo: null });
          setValue('address.coordinates', coordinates, { shouldDirty: true });
          toast.error('Location captured but address details could not be fetched', {
            id: 'geolocation',
          });
        }
      },
      () => {
        setLocation((prev) => ({ ...prev, isLocating: false }));
        toast.error('Unable to get your location. Use manual entry instead.', {
          id: 'geolocation',
        });
        setAddressMethod('manual');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }, [fetchAddressFromCoordinates, setValue]);

  const onSubmit = (values) => {
    const auError = validateAuPhoneOptional(phoneNational);
    if (auError) {
      setPhoneError(auError);
      return;
    }

    const phoneE164 = phoneNational.trim()
      ? toE164('AU', phoneNational) || toE164Au(phoneNational)
      : '';

    const payload = {};

    if (canEditRestrictedFields) {
      payload.accountType = values.accountType;
      if (values.accountType === 'organization') {
        payload.organizationName = values.organizationName;
        payload.abn = values.abn;
      }
    }

    if (values.ndisNumber !== undefined) payload.ndisNumber = values.ndisNumber;

    payload.address = {
      street: values.address?.street || '',
      suburb: values.address?.suburb || '',
      state: values.address?.state || '',
      postcode: values.address?.postcode || '',
    };
    if (location.coordinates && addressMethod === 'geolocation') {
      payload.address.coordinates = location.coordinates;
    }

    payload.emergencyContact = {
      name: values.emergencyContact?.name || '',
      phone: phoneE164 || '',
    };

    const cleanedPayload = Object.fromEntries(
      Object.entries(payload).filter(([, value]) => {
        if (value === '' || value === null || value === undefined) return false;
        if (typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0) {
          return false;
        }
        return true;
      }),
    );

    update(cleanedPayload, {
      onSuccess: () => {
        reset({
          ...values,
          emergencyContact: {
            ...values.emergencyContact,
            phone: phoneE164,
          },
        });
        toast.success('Basic information updated successfully');
      },
      onError: (err) => {
        if (err?.response?.data?.code === 'RESTRICTED_EDIT') {
          const errorData = err.response.data;
          let message =
            errorData.message ||
            'Account type, organization name, and ABN cannot be changed after verification.';
          if (errorData.suggestion) message += ` ${errorData.suggestion}`;
          toast.error(message, { duration: 8000 });
          return;
        }
        toast.error(formatApiError(err));
      },
    });
  };

  const showAddressFields =
    addressMethod === 'manual' ||
    (addressMethod === 'geolocation' && Boolean(location.coordinates));

  const resetForm = () => {
    reset(defaultValues);
    const stored = splitStoredPhone(defaultValues.emergencyContact.phone || '', 'AU');
    setPhoneNational(stored.national || '');
    setPhoneError(undefined);
    if (basicInfo?.address?.coordinates?.length === 2) {
      setAddressMethod('geolocation');
      setLocation({
        coordinates: basicInfo.address.coordinates,
        isLocating: false,
        addressInfo: null,
      });
    } else {
      setAddressMethod('manual');
      setLocation({ coordinates: null, isLocating: false, addressInfo: null });
    }
  };

  return (
    <ClientProfileShell
      title="Basic information"
      description="Account details, service address, and emergency contact for your care profile."
      statusBanner={
        !canEditRestrictedFields ? (
          <StatusBanner
            variant="locked"
            title="Some account fields are locked"
            badge={profileStatus}
            badgeVariant="success"
          >
            Account type, organization name, and ABN can’t be edited after verification. You can
            still update NDIS number, address, and emergency contact.
          </StatusBanner>
        ) : null
      }
    >
      {isLoading ? <ProfileFormSkeleton variant="basic" /> : null}

      {isError ? (
        <div
          className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-4 text-body-sm text-fg-error"
          role="alert"
        >
          <p>{error?.message || 'Basic information could not be loaded.'}</p>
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
        <form className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)} noValidate>
          <SettingsCard title="Account" description="Who this care profile belongs to.">
            <div className="grid gap-4 py-4 sm:grid-cols-2 sm:items-start">
              <div className="flex min-w-0 flex-col gap-1.5">
                <p className="text-body-sm font-medium text-fg-primary">Profile status</p>
                <div className="flex h-12 items-center">
                  <Badge
                    variant={STATUS_BADGE[profileStatus] || 'gray'}
                    size="lg"
                    className="capitalize"
                  >
                    {profileStatus}
                  </Badge>
                </div>
                <p className="text-body-sm text-fg-secondary">
                  Admin verification controls matching and locked fields.
                </p>
              </div>

              <Controller
                name="accountType"
                control={control}
                render={({ field }) => (
                  <ProfileFieldSelect
                    name={field.name}
                    label="Account type"
                    value={field.value}
                    onChange={field.onChange}
                    disabled={!canEditRestrictedFields || isUpdating}
                    description={
                      !canEditRestrictedFields
                        ? 'Cannot be changed after verification'
                        : undefined
                    }
                    options={ACCOUNT_TYPES}
                  />
                )}
              />
            </div>

            {accountType === 'organization' ? (
              <div className="grid gap-4 py-4 sm:grid-cols-2 sm:items-start">
                <TextField
                  label="Organization name"
                  required
                  disabled={!canEditRestrictedFields || isUpdating}
                  error={errors.organizationName?.message}
                  description={
                    !canEditRestrictedFields
                      ? 'Cannot be changed after verification'
                      : undefined
                  }
                  inputClassName="bg-bg-secondary"
                  {...register('organizationName')}
                />
                <TextField
                  label="ABN"
                  required
                  disabled={!canEditRestrictedFields || isUpdating}
                  error={errors.abn?.message}
                  placeholder="11 digits"
                  description={
                    !canEditRestrictedFields
                      ? 'Cannot be changed after verification'
                      : undefined
                  }
                  inputClassName="bg-bg-secondary tabular-nums"
                  {...register('abn')}
                />
              </div>
            ) : null}
          </SettingsCard>

          <SettingsCard
            title="Service address"
            description="Where support is usually delivered."
          >
            <div className="grid gap-3 py-4 sm:grid-cols-2">
              <MethodCard
                selected={addressMethod === 'geolocation'}
                onSelect={() => setAddressMethod('geolocation')}
                icon={LocateFixed}
                title="Use current location"
                description="Fill address from GPS"
              />
              <MethodCard
                selected={addressMethod === 'manual'}
                onSelect={() => setAddressMethod('manual')}
                icon={Pencil}
                title="Enter manually"
                description="Type street and suburb"
              />
            </div>

            {addressMethod === 'geolocation' ? (
              <div className="flex flex-col gap-3 border-t border-border-default py-4">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="cursor-pointer self-start"
                  disabled={location.isLocating || isUpdating}
                  onClick={handleGetCurrentLocation}
                >
                  <LocateFixed className="h-4 w-4" aria-hidden="true" />
                  {location.isLocating
                    ? 'Detecting location…'
                    : location.coordinates
                      ? 'Update location'
                      : 'Detect my location'}
                </Button>
                {location.addressInfo?.displayName ? (
                  <p className="flex items-start gap-2 text-body-sm text-fg-secondary">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-fg-brand" aria-hidden="true" />
                    <span>{location.addressInfo.displayName}</span>
                  </p>
                ) : null}
              </div>
            ) : null}

            {showAddressFields ? (
              <div className="border-t border-border-default py-4">
                <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
                  <div data-field="address.street">
                    <TextField
                      label="Street address"
                      required
                      error={errors.address?.street?.message}
                      placeholder="123 Main Street"
                      inputClassName="bg-bg-secondary"
                      disabled={isUpdating}
                      {...register('address.street')}
                    />
                  </div>

                  <Controller
                    name="address.suburb"
                    control={control}
                    render={({ field }) => (
                      <SuburbSearchField
                        label="Suburb"
                        required
                        value={field.value || ''}
                        disabled={isUpdating}
                        error={errors.address?.suburb?.message}
                        placeholder="Search suburb or postcode"
                        onChange={field.onChange}
                        onSelect={(label, item) => {
                          const suburb = item?.place_name || String(label).split(',')[0].trim();
                          field.onChange(suburb);
                          if (item?.postcode != null) {
                            setValue('address.postcode', String(item.postcode), {
                              shouldValidate: true,
                              shouldDirty: true,
                            });
                          }
                          if (item?.state_code) {
                            setValue('address.state', item.state_code, {
                              shouldValidate: true,
                              shouldDirty: true,
                            });
                          }
                        }}
                      />
                    )}
                  />

                  <Controller
                    name="address.state"
                    control={control}
                    render={({ field }) => (
                      <ProfileFieldSelect
                        name={field.name}
                        label="State"
                        required
                        value={field.value}
                        onChange={field.onChange}
                        disabled={isUpdating}
                        error={errors.address?.state?.message}
                        placeholder="Select state"
                        options={AUSTRALIAN_STATES.map((code) => ({
                          value: code,
                          label: `${code} — ${AUSTRALIAN_STATE_LABELS[code]}`,
                        }))}
                      />
                    )}
                  />

                  <Controller
                    name="address.postcode"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        label="Postcode"
                        required
                        error={errors.address?.postcode?.message}
                        placeholder="6000"
                        inputClassName="bg-bg-secondary tabular-nums"
                        disabled={isUpdating}
                        value={field.value || ''}
                        onBlur={field.onBlur}
                        onChange={(event) => {
                          const digits = event.target.value.replace(/\D/g, '').slice(0, 5);
                          field.onChange(digits);
                        }}
                        maxLength={5}
                      />
                    )}
                  />
                </div>

                {location.coordinates?.length === 2 ? (
                  <p className="mt-3 text-body-sm tabular-nums text-fg-tertiary">
                    Coordinates: {location.coordinates[1].toFixed(6)},{' '}
                    {location.coordinates[0].toFixed(6)}
                  </p>
                ) : null}
              </div>
            ) : null}
          </SettingsCard>

          <SettingsCard
            title="Additional details"
            description="Optional identifiers and emergency contact."
            footer={
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="cursor-pointer"
                  disabled={isUpdating || !isDirty}
                  onClick={resetForm}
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
            <div className="flex flex-col gap-4 py-4 lg:flex-row lg:items-start">
              <div className="min-w-0 flex-1">
                <TextField
                  label="NDIS number"
                  placeholder="Optional participant number"
                  inputClassName="bg-bg-secondary tabular-nums"
                  disabled={isUpdating}
                  {...register('ndisNumber')}
                />
              </div>
              <div className="min-w-0 flex-1">
                <TextField
                  label="Emergency contact"
                  placeholder="Name of someone we can reach"
                  inputClassName="bg-bg-secondary"
                  disabled={isUpdating}
                  {...register('emergencyContact.name')}
                />
              </div>
              <div className="min-w-0 flex-1" data-field="emergencyContact.phone">
                <PhoneNumberField
                  label="Emergency phone"
                  required={false}
                  error={phoneError}
                  country="AU"
                  lockCountry
                  value={phoneNational}
                  disabled={isUpdating}
                  controlClassName="bg-bg-secondary"
                  onCountryChange={() => {}}
                  onValueChange={(value) => {
                    setPhoneNational(value);
                    const nextError = validateAuPhoneOptional(value);
                    if (phoneError || nextError) setPhoneError(nextError);
                    const e164 = value.trim()
                      ? toE164('AU', value) || toE164Au(value) || ''
                      : '';
                    setValue('emergencyContact.phone', e164, {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                  }}
                  onBlur={() => {
                    setPhoneError(validateAuPhoneOptional(phoneNational));
                  }}
                />
              </div>
            </div>
          </SettingsCard>
        </form>
      ) : null}
    </ClientProfileShell>
  );
};

export default BasicInformation;
