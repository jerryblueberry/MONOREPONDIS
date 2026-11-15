import { useCallback, useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, X } from 'lucide-react';
import ClientProfileShell from '../../../components/ClientComponents/ClientProfile/ClientProfileShell';
import { ProfileFormSkeleton } from '../../../components/ClientComponents/ClientProfile/ProfileFormSkeleton';
import {
  ProfileFieldSelect,
  SettingsCard,
} from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives';
import { Button } from '../../../components/ui/button/button';
import { TextField } from '../../../components/ui/fields/TextField';
import RichTextField from '../../../components/ui/rich-text/RichTextField';
import { useCommunication } from '../../../stores/useClientProfileStore';

const COMMUNICATION_METHODS = ['email', 'sms', 'phone', 'portal'];
const COMMUNICATION_METHOD_LABELS = {
  email: 'Email',
  sms: 'SMS',
  phone: 'Phone',
  portal: 'Portal',
};

const LANGUAGES = [
  'English',
  'Mandarin',
  'Cantonese',
  'Arabic',
  'Vietnamese',
  'Italian',
  'Greek',
  'Spanish',
  'Other',
];

const NOTES_MAX = 800;
const NOTES_EDITOR = '[&_.ql-editor]:min-h-24';

const communicationSchema = z.object({
  preferredMethod: z.enum(COMMUNICATION_METHODS).optional(),
  preferredLanguage: z.string().optional(),
  accessibilityNeeds: z.array(z.string()).optional(),
  communicationNotes: z.string().optional(),
});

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

const Communication = () => {
  const { data: communication, isLoading, isError, error, update, isUpdating, refetch } =
    useCommunication();
  const [accessibilityInput, setAccessibilityInput] = useState('');

  const defaultValues = useMemo(
    () => ({
      preferredMethod: communication?.preferredMethod || 'email',
      preferredLanguage: communication?.preferredLanguage || 'English',
      accessibilityNeeds: communication?.accessibilityNeeds || [],
      communicationNotes: communication?.communicationNotes || '',
    }),
    [communication],
  );

  const {
    handleSubmit,
    watch,
    reset,
    control,
    setValue,
    formState: { isDirty },
  } = useForm({
    defaultValues,
    resolver: zodResolver(communicationSchema),
    mode: 'onBlur',
  });

  const accessibilityNeeds = watch('accessibilityNeeds') || [];

  useEffect(() => {
    if (communication) reset(defaultValues);
  }, [communication, defaultValues, reset]);

  const addNeed = useCallback(() => {
    const next = accessibilityInput.trim();
    if (!next || accessibilityNeeds.includes(next)) return;
    setValue('accessibilityNeeds', [...accessibilityNeeds, next], {
      shouldValidate: true,
      shouldDirty: true,
    });
    setAccessibilityInput('');
  }, [accessibilityInput, accessibilityNeeds, setValue]);

  const removeNeed = useCallback(
    (need) => {
      setValue(
        'accessibilityNeeds',
        accessibilityNeeds.filter((item) => item !== need),
        { shouldValidate: true, shouldDirty: true },
      );
    },
    [accessibilityNeeds, setValue],
  );

  const onSubmit = (values) => {
    update(values, {
      onSuccess: () => {
        reset(values);
        setAccessibilityInput('');
      },
    });
  };

  return (
    <ClientProfileShell
      title="Communication"
      description="How we should contact you, and any accessibility needs for messages and calls."
    >
      {isLoading ? <ProfileFormSkeleton variant="communication" /> : null}

      {isError ? (
        <div
          className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-4 text-body-sm text-fg-error"
          role="alert"
        >
          <p>{error?.message || 'Communication preferences could not be loaded.'}</p>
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
          <SettingsCard
            title="Contact preferences"
            description="Primary channel and language for care-related contact."
          >
            <div className="grid gap-4 py-4 sm:grid-cols-2">
              <Controller
                name="preferredMethod"
                control={control}
                render={({ field }) => (
                  <ProfileFieldSelect
                    name={field.name}
                    label="Preferred method"
                    value={field.value}
                    onChange={field.onChange}
                    disabled={isUpdating}
                    options={COMMUNICATION_METHODS.map((method) => ({
                      value: method,
                      label: COMMUNICATION_METHOD_LABELS[method] || method,
                    }))}
                  />
                )}
              />
              <Controller
                name="preferredLanguage"
                control={control}
                render={({ field }) => (
                  <ProfileFieldSelect
                    name={field.name}
                    label="Preferred language"
                    value={field.value}
                    onChange={field.onChange}
                    disabled={isUpdating}
                    options={LANGUAGES.map((language) => ({
                      value: language,
                      label: language,
                    }))}
                  />
                )}
              />
            </div>
          </SettingsCard>

          <SettingsCard
            title="Accessibility needs"
            description="Optional supports for reading, hearing, or interacting with messages."
          >
            <div className="flex flex-col gap-3 py-4">
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <TextField
                    label="Add need"
                    value={accessibilityInput}
                    onChange={(event) => setAccessibilityInput(event.target.value)}
                    placeholder="e.g. Large print, Auslan interpreter"
                    inputClassName="bg-bg-secondary"
                    disabled={isUpdating}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        addNeed();
                      }
                    }}
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="h-12 cursor-pointer shrink-0 px-3"
                  disabled={isUpdating || !accessibilityInput.trim()}
                  onClick={addNeed}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </Button>
              </div>
              <ChipList
                items={accessibilityNeeds}
                onRemove={removeNeed}
                emptyLabel="No accessibility needs added."
              />
            </div>
          </SettingsCard>

          <SettingsCard
            title="Additional notes"
            description="Anything else contact teams should know."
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
                    setAccessibilityInput('');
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
            <div className="py-4" data-field="communicationNotes">
              <Controller
                name="communicationNotes"
                control={control}
                render={({ field }) => (
                  <RichTextField
                    value={field.value || ''}
                    onChange={field.onChange}
                    placeholder="Best times to call, preferred formats, or other contact details"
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

export default Communication;
