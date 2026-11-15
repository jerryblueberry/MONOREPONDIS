import React, { useCallback, useMemo } from 'react';
import { Badge } from '../../ui/badge/badge';
import { Button } from '../../ui/button/button';
import { TextField } from '../../ui/fields';
import { PhoneNumberField, phoneFieldError, splitStoredPhone, toE164 } from '../../ui/fields/PhoneField';
import { cn } from '../../../lib/cn';
import { StatusBanner } from '../../ClientComponents/ClientSettings/SettingsPrimitives';

const fieldChrome = 'bg-bg-secondary focus-within:bg-bg-primary';

const statusBadge = (ref) => {
  const status = ref?.status || (ref?.verified ? 'verified' : 'pending');
  if (status === 'verified') return { variant: 'success', label: 'Verified' };
  if (status === 'declined') return { variant: 'error', label: 'Declined' };
  if (status === 'invited') return { variant: 'brand', label: 'Invited' };
  return { variant: 'gray', label: 'Pending' };
};

const WorkerOnboardingReferences = ({
  references,
  formErrors,
  onRemoveReference,
  onUpdateReference,
  maxReferences = 2,
}) => {
  const isValidEmail = useCallback((email) => {
    if (!email) return false;
    const re = /^(?:[a-zA-Z0-9_'^&+\-])+(?:\.(?:[a-zA-Z0-9_'^&+\-])+)*@(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/;
    return re.test(String(email).trim());
  }, []);

  const isValidName = useCallback((name) => {
    const n = (name || '').trim();
    if (n.length < 2) return false;
    return /^[\p{L} .'-]{2,}$/u.test(n);
  }, []);

  const duplicateIndexSets = useMemo(() => {
    const emails = references.map((reference) => (reference?.email || '').trim().toLowerCase());
    const phones = references.map((reference) => {
      const { country, national } = splitStoredPhone(reference?.phone, reference?.phoneCountry);
      return toE164(country, national) || '';
    });
    const names = references.map((reference) => (reference?.name || '').trim().toLowerCase());

    const duplicateIndices = (values) => values
      .map((value, index) => ({ value, index }))
      .filter(({ value }, _, all) => value && all.filter((item) => item.value === value).length > 1)
      .map(({ index }) => index);

    return {
      email: new Set(duplicateIndices(emails)),
      phone: new Set(duplicateIndices(phones)),
      name: new Set(duplicateIndices(names)),
    };
  }, [references]);

  const filledReferences = useMemo(() => (
    Array.from({ length: maxReferences }).map((_, index) => (
      references[index] || { name: '', position: '', company: '', phone: '', email: '' }
    ))
  ), [references, maxReferences]);

  const formMessage = formErrors?.refLimit || formErrors?.references || '';

  const completedCount = filledReferences.filter(
    (r) => r.name && r.email && r.phone && r.position
  ).length;
  const verifiedCount = filledReferences.filter(
    (r) => r.verified || r.status === 'verified'
  ).length;

  return (
    <div className="flex w-full min-w-0 flex-col gap-5 rounded-md border border-border-default bg-bg-primary px-4 py-5 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-body-md font-semibold text-fg-primary">Professional references</h2>
          <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
            Provide two people who can confirm your experience. Both contacts are required to continue; verification can finish after onboarding.
          </p>
        </div>
        <Badge
          variant={completedCount >= maxReferences ? 'success' : 'error'}
          fill="subtle"
          size="lg"
        >
          {completedCount >= maxReferences ? 'Complete' : 'Required'}
        </Badge>
      </div>

      {completedCount > 0 ? (
        <StatusBanner variant="info" title="Reference progress">
          {completedCount}/{maxReferences} contacts submitted
          {verifiedCount > 0 ? ` · ${verifiedCount} verified` : ''}.
          Unique email and phone are required for each person.
        </StatusBanner>
      ) : null}

      {formMessage ? (
        <p role="alert" className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-3 text-body-sm text-fg-error">
          {formMessage}
        </p>
      ) : null}

      <div className="flex flex-col items-stretch gap-4 lg:flex-row lg:items-start lg:gap-6">
        {filledReferences.map((ref, index) => {
          const badge = statusBadge(ref);
          const nameInvalid = Boolean(formErrors?.[`ref${index}_name`])
            || duplicateIndexSets.name.has(index)
            || (Boolean(ref.name) && !isValidName(ref.name));
          const nameError = duplicateIndexSets.name.has(index)
            ? 'Use a different name for each reference.'
            : formErrors?.[`ref${index}_name`]
              || (ref.name && !isValidName(ref.name) ? 'Enter a valid name (at least 2 letters).' : undefined);
          const positionError = formErrors?.[`ref${index}_position`] || undefined;
          const companyError = formErrors?.[`ref${index}_company`] || undefined;
          const emailInvalid = Boolean(formErrors?.[`ref${index}_email`])
            || duplicateIndexSets.email.has(index)
            || (Boolean(ref.email) && !isValidEmail(ref.email));
          const emailError = duplicateIndexSets.email.has(index)
            ? 'Each reference needs a different email.'
            : formErrors?.[`ref${index}_email`]
              || (ref.email && !isValidEmail(ref.email) ? 'Enter a valid email address.' : undefined);
          const { country, national } = splitStoredPhone(ref.phone, ref.phoneCountry);
          const phoneDuplicate = duplicateIndexSets.phone.has(index);
          const phoneInvalid = Boolean(national.trim()) && !toE164(country, national);
          const phoneError = phoneDuplicate
            ? 'Each reference needs a different phone number.'
            : formErrors?.[`ref${index}_phone`]
              || (phoneInvalid ? phoneFieldError(country, national) : '');
          const cardErrors = [nameError, positionError, companyError, phoneError, emailError].filter(Boolean);
          const subtitle = ref.position && ref.company
            ? `${ref.position} at ${ref.company}`
            : ref.position || ref.company || 'Name, role, phone, and email';

          return (
            <section
              key={index}
              aria-labelledby={`reference-${index}-title`}
              className={cn(
                'flex min-w-0 flex-1 flex-col rounded-sm border bg-bg-primary',
                cardErrors.length ? 'border-border-error' : 'border-border-default',
              )}
            >
              <div className="flex items-start justify-between gap-3 border-b border-border-default px-4 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 id={`reference-${index}-title`} className="text-body-md font-medium text-fg-primary">
                      {ref.name?.trim() || `Reference ${index + 1}`}
                    </h3>
                    <Badge variant={badge.variant} fill="subtle" size="lg">
                      {badge.label}
                    </Badge>
                  </div>
                  <p className="mt-1 truncate text-body-sm text-fg-secondary">{subtitle}</p>
                </div>
                {cardErrors.length ? (
                  <Badge variant="error" fill="subtle" size="lg">
                    {cardErrors.length === 1 ? '1 issue' : `${cardErrors.length} issues`}
                  </Badge>
                ) : null}
              </div>

              <div className="flex flex-col gap-4 p-4">
                <TextField
                  className="w-full min-w-0"
                  inputClassName={fieldChrome}
                  label="Full name"
                  value={ref.name || ''}
                  onChange={(event) => onUpdateReference(index, 'name', event.target.value)}
                  placeholder="Enter full name"
                  id={`ref${index}_name`}
                  name={`ref${index}_name`}
                  error={nameError || (nameInvalid ? 'Full name is required.' : undefined)}
                  required
                  aria-label={`Reference ${index + 1} full name`}
                />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <TextField
                    className="w-full min-w-0"
                    inputClassName={fieldChrome}
                    label="Job title"
                    value={ref.position || ''}
                    onChange={(event) => onUpdateReference(index, 'position', event.target.value)}
                    placeholder="e.g. Senior manager"
                    id={`ref${index}_position`}
                    name={`ref${index}_position`}
                    error={positionError}
                    required
                    aria-label={`Reference ${index + 1} job title`}
                  />
                  <TextField
                    className="w-full min-w-0"
                    inputClassName={fieldChrome}
                    label="Company"
                    value={ref.company || ''}
                    onChange={(event) => onUpdateReference(index, 'company', event.target.value)}
                    placeholder="Where they work"
                    id={`ref${index}_company`}
                    name={`ref${index}_company`}
                    error={companyError}
                    description={companyError ? undefined : 'Optional'}
                    aria-label={`Reference ${index + 1} company`}
                  />
                </div>
                <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
                  <PhoneNumberField
                    id={`ref${index}_phone`}
                    label="Phone"
                    country={country}
                    value={national}
                    required
                    className="w-full min-w-0"
                    controlClassName={fieldChrome}
                    error={phoneError}
                    onCountryChange={(iso) => onUpdateReference(index, { phoneCountry: iso, phone: national })}
                    onValueChange={(next) => onUpdateReference(index, { phone: next, phoneCountry: country })}
                  />
                  <TextField
                    className="w-full min-w-0"
                    inputClassName={fieldChrome}
                    label="Email"
                    type="email"
                    value={ref.email || ''}
                    onChange={(event) => onUpdateReference(index, 'email', event.target.value)}
                    placeholder="name@company.com"
                    id={`ref${index}_email`}
                    name={`ref${index}_email`}
                    error={emailError || (emailInvalid ? 'Email is required.' : undefined)}
                    required
                    aria-label={`Reference ${index + 1} email`}
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => onRemoveReference(index)}
                  >
                    Clear
                  </Button>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};

export default React.memo(WorkerOnboardingReferences);
