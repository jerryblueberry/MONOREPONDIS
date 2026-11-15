import { useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { ChevronDown } from 'lucide-react';
import ClientSettingsShell from '../../../components/ClientComponents/ClientSettings/ClientSettingsShell';
import {
  SettingsCard,
  SettingsRow,
  selectClass,
} from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives';
import { Button } from '../../../components/ui/button/button';
import {
  NeedsOnboardingState,
  isNoProfileError,
} from '../../../components/ClientComponents/ClientSettings/SettingsEmptyStates';
import { useLocaleSettings } from '../../../stores/useClientProfileStore';

const LOCALES = [
  { value: 'en-AU', label: 'English (Australia)' },
  { value: 'en-US', label: 'English (United States)' },
  { value: 'en-GB', label: 'English (United Kingdom)' },
];

const TIMEZONES = [
  'Australia/Sydney',
  'Australia/Melbourne',
  'Australia/Brisbane',
  'Australia/Perth',
  'Australia/Adelaide',
  'Australia/Darwin',
  'Australia/Hobart',
  'Pacific/Auckland',
];

const CURRENCIES = [
  { value: 'AUD', label: 'AUD — Australian dollar' },
  { value: 'NZD', label: 'NZD — New Zealand dollar' },
  { value: 'USD', label: 'USD — US dollar' },
];

const DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'];

const SelectControl = ({ label, value, onChange, children }) => (
  <label className="relative block">
    <span className="mb-1.5 block text-body-sm font-medium text-fg-primary">{label}</span>
    <select
      className={`${selectClass} cursor-pointer pr-10`}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {children}
    </select>
    <ChevronDown
      className="pointer-events-none absolute right-3 top-[2.65rem] h-4 w-4 -translate-y-1/2 text-fg-tertiary"
      aria-hidden="true"
    />
  </label>
);

const LocaleSettings = () => {
  const { data, isLoading, isError, error, refetch, updateAsync, isUpdating } = useLocaleSettings();
  const needsOnboarding = isError && isNoProfileError(error);
  const { control, handleSubmit, reset } = useForm({
    defaultValues: {
      locale: 'en-AU',
      timezone: 'Australia/Sydney',
      currency: 'AUD',
      dateFormat: 'DD/MM/YYYY',
    },
  });

  useEffect(() => {
    if (data) {
      reset({
        locale: data.locale || 'en-AU',
        timezone: data.timezone || 'Australia/Sydney',
        currency: data.currency || 'AUD',
        dateFormat: data.dateFormat || 'DD/MM/YYYY',
      });
    }
  }, [data, reset]);

  const onSubmit = async (values) => {
    await updateAsync(values);
  };

  return (
    <ClientSettingsShell
      title="Language & region"
      description="Controls how dates, times, and currency appear across your care portal. Defaults follow Australian NDIS practice."
    >
      {isLoading ? (
        <div className="h-48 animate-pulse rounded-md bg-bg-tertiary" aria-hidden="true" />
      ) : null}

      {needsOnboarding ? <NeedsOnboardingState /> : null}

      {isError && !needsOnboarding ? (
        <div
          className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-4 text-body-sm text-fg-error"
          role="alert"
        >
          <p>Language settings could not be loaded.</p>
          <Button type="button" variant="secondary" size="sm" className="mt-2 cursor-pointer" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : null}

      {!isLoading && !isError ? (
        <form onSubmit={handleSubmit(onSubmit)}>
          <SettingsCard
            title="Display preferences"
            description="These settings apply to this account only."
            footer={
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="cursor-pointer"
                  disabled={isUpdating}
                  onClick={() =>
                    reset({
                      locale: data?.locale || 'en-AU',
                      timezone: data?.timezone || 'Australia/Sydney',
                      currency: data?.currency || 'AUD',
                      dateFormat: data?.dateFormat || 'DD/MM/YYYY',
                    })
                  }
                >
                  Reset
                </Button>
                <Button type="submit" className="cursor-pointer" disabled={isUpdating}>
                  {isUpdating ? 'Saving…' : 'Save changes'}
                </Button>
              </div>
            }
          >
            <SettingsRow label="Language" description="Portal language and number formatting.">
              <Controller
                name="locale"
                control={control}
                render={({ field }) => (
                  <SelectControl label="Locale" value={field.value} onChange={field.onChange}>
                    {LOCALES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </SelectControl>
                )}
              />
            </SettingsRow>
            <SettingsRow label="Timezone" description="Used for session times and reminders.">
              <Controller
                name="timezone"
                control={control}
                render={({ field }) => (
                  <SelectControl label="Timezone" value={field.value} onChange={field.onChange}>
                    {TIMEZONES.map((zone) => (
                      <option key={zone} value={zone}>
                        {zone.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </SelectControl>
                )}
              />
            </SettingsRow>
            <SettingsRow label="Currency" description="Shown on invoices and budget summaries.">
              <Controller
                name="currency"
                control={control}
                render={({ field }) => (
                  <SelectControl label="Currency" value={field.value} onChange={field.onChange}>
                    {CURRENCIES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </SelectControl>
                )}
              />
            </SettingsRow>
            <SettingsRow label="Date format">
              <Controller
                name="dateFormat"
                control={control}
                render={({ field }) => (
                  <SelectControl label="Date format" value={field.value} onChange={field.onChange}>
                    {DATE_FORMATS.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {fmt}
                      </option>
                    ))}
                  </SelectControl>
                )}
              />
            </SettingsRow>
          </SettingsCard>
        </form>
      ) : null}
    </ClientSettingsShell>
  );
};

export default LocaleSettings;
