import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { FormDrawer } from '../../../ui/dialog';
import { Button } from '../../../ui/button/button';
import { Badge } from '../../../ui/badge';
import { EmailField, TextField } from '../../../ui/fields';
import {
  PhoneNumberField,
  phoneFieldError,
  splitStoredPhone,
  toE164,
} from '../../../ui/fields/PhoneField';
import { updateWorkHistorySection } from '../../../../api/axios';
import { applyWorkHistorySectionToOnboardingCache } from './workHistoryCache';

const MAX_REFERENCES = 2;

const emptyReference = () => ({
  name: '',
  company: '',
  position: '',
  email: '',
  phone: '',
  phoneCountry: 'AU',
});

const ProfessionalReferencesEditDrawer = ({
  open,
  onClose,
  initialReferences = [],
  focusIndex = null,
  onSaveSuccess = null,
}) => {
  const queryClient = useQueryClient();
  const [references, setReferences] = useState([]);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [banner, setBanner] = useState('');

  useEffect(() => {
    if (!open) return;
    const formatted = (Array.isArray(initialReferences) ? initialReferences : []).map((ref) => {
      const { country, national } = splitStoredPhone(ref.phone, ref.phoneCountry);
      return {
        name: ref.name || '',
        company: ref.company || '',
        position: ref.position || '',
        email: ref.email || '',
        phone: national,
        phoneCountry: country || 'AU',
      };
    });
    setReferences(formatted.length > 0 ? formatted.slice(0, MAX_REFERENCES) : [emptyReference()]);
    setErrors({});
    setBanner('');
    if (typeof focusIndex === 'number' && focusIndex >= 0) {
      requestAnimationFrame(() => {
        document.getElementById(`reference-panel-${focusIndex}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
        });
      });
    }
  }, [open, initialReferences, focusIndex]);

  const handleChange = useCallback((index, patch) => {
    setReferences((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], ...patch };
      return updated;
    });
    setErrors((prev) => {
      const next = { ...prev };
      Object.keys(patch).forEach((field) => {
        delete next[`ref${index}_${field}`];
      });
      return next;
    });
  }, []);

  const handleAdd = useCallback(() => {
    setReferences((prev) => {
      if (prev.length >= MAX_REFERENCES) return prev;
      return [...prev, emptyReference()];
    });
  }, []);

  const handleRemove = useCallback((index) => {
    setReferences((prev) => {
      if (prev.length <= 1) {
        toast.error('At least one reference is required');
        return prev;
      }
      return prev.filter((_, i) => i !== index);
    });
  }, []);

  const validateForm = useCallback(() => {
    const nextErrors = {};
    if (references.length === 0) {
      nextErrors.general = 'At least one reference is required';
      setErrors(nextErrors);
      return false;
    }

    references.forEach((ref, index) => {
      if (!ref.name?.trim()) nextErrors[`ref${index}_name`] = 'Name is required';
      if (!ref.position?.trim()) nextErrors[`ref${index}_position`] = 'Position is required';
      if (!ref.email?.trim()) {
        nextErrors[`ref${index}_email`] = 'Email is required';
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ref.email)) {
        nextErrors[`ref${index}_email`] = 'Enter a valid email address';
      }
      const phoneError = phoneFieldError(ref.phoneCountry || 'AU', ref.phone);
      if (phoneError) nextErrors[`ref${index}_phone`] = phoneError;
    });

    const emails = references.map((r) => r.email?.toLowerCase()?.trim()).filter(Boolean);
    references.forEach((ref, index) => {
      const email = ref.email?.toLowerCase()?.trim();
      if (email && emails.indexOf(email) !== emails.lastIndexOf(email)) {
        nextErrors[`ref${index}_email`] = 'Each reference needs a unique email';
      }
    });

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }, [references]);

  const handleClose = useCallback(() => {
    if (isSubmitting) return;
    setBanner('');
    setErrors({});
    onClose?.();
  }, [isSubmitting, onClose]);

  const handleSubmit = useCallback(async () => {
    if (!validateForm()) {
      setBanner('Please fix the errors before saving');
      return;
    }
    setIsSubmitting(true);
    setBanner('');
    try {
      const transformedData = references.map((ref) => {
        const e164 = toE164(ref.phoneCountry || 'AU', ref.phone);
        return {
          name: ref.name.trim(),
          company: ref.company?.trim() || '',
          position: ref.position.trim(),
          email: ref.email.trim().toLowerCase(),
          phone: e164 || ref.phone.trim(),
        };
      });
      const response = await updateWorkHistorySection('references', transformedData);
      if (response.data.success) {
        applyWorkHistorySectionToOnboardingCache(queryClient, 'references', {
          references: response.data.data?.references || transformedData,
          profileCompletion: response.data.data?.profileCompletion,
        });
        // Reference-check sync runs in the background; refresh list quietly later.
        queryClient.invalidateQueries({
          queryKey: ['references'],
          refetchType: 'inactive',
        });
        toast.success('References updated successfully');
        onSaveSuccess?.();
        onClose?.();
      }
    } catch (error) {
      const message = error?.response?.data?.message || error?.message || 'Failed to update references';
      setBanner(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }, [references, validateForm, queryClient, onSaveSuccess, onClose]);

  return (
    <FormDrawer
      open={open}
      onOpenChange={(next) => { if (!next) handleClose(); }}
      title="Edit professional references"
      description="People who can confirm how you work. Up to two contacts."
      onClose={handleClose}
      closeDisabled={isSubmitting}
      banner={banner ? (
        <p role="alert" className="mx-4 mt-4 rounded-sm bg-bg-error-subtle px-3 py-2 text-body-sm text-fg-error sm:mx-6">
          {banner}
        </p>
      ) : null}
      footer={(
        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={handleClose}
            disabled={isSubmitting}
            className="w-full cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="w-full cursor-pointer"
          >
            {isSubmitting ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      )}
    >
      <div className="flex flex-col gap-4">
        {errors.general ? (
          <p className="text-body-sm text-fg-error" role="alert">{errors.general}</p>
        ) : null}

        {references.map((ref, index) => (
          <div
            key={`ref-${index}`}
            id={`reference-panel-${index}`}
            className="rounded-sm border border-border-default px-3 py-4 sm:px-4"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <Badge size="lg" variant="brand" fill="subtle">
                Reference {index + 1}
              </Badge>
              {references.length > 1 ? (
                <Button
                  type="button"
                  variant="tertiary"
                  size="md"
                  leadingIcon={<Trash2 aria-hidden="true" />}
                  onClick={() => handleRemove(index)}
                  disabled={isSubmitting}
                  className="cursor-pointer text-fg-error hover:bg-bg-error-subtle hover:text-fg-error"
                >
                  Remove
                </Button>
              ) : null}
            </div>

            <div className="flex flex-col gap-4">
              <TextField
                label="Full name"
                required
                value={ref.name}
                onChange={(event) => handleChange(index, { name: event.target.value })}
                disabled={isSubmitting}
                error={errors[`ref${index}_name`]}
              />
              <TextField
                label="Company"
                value={ref.company}
                onChange={(event) => handleChange(index, { company: event.target.value })}
                disabled={isSubmitting}
              />
              <TextField
                label="Position / job title"
                required
                value={ref.position}
                onChange={(event) => handleChange(index, { position: event.target.value })}
                disabled={isSubmitting}
                error={errors[`ref${index}_position`]}
                placeholder="e.g. Manager, Supervisor"
              />
              <EmailField
                label="Email"
                required
                value={ref.email}
                onChange={(event) => handleChange(index, { email: event.target.value })}
                disabled={isSubmitting}
                error={errors[`ref${index}_email`]}
                description="We'll contact them at this address."
              />
              <PhoneNumberField
                label="Phone number"
                required
                country={ref.phoneCountry || 'AU'}
                value={ref.phone}
                onCountryChange={(iso) => handleChange(index, { phoneCountry: iso })}
                onValueChange={(next) => handleChange(index, { phone: next })}
                disabled={isSubmitting}
                error={errors[`ref${index}_phone`]}
              />
            </div>
          </div>
        ))}

        {references.length < MAX_REFERENCES ? (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            leadingIcon={<Plus aria-hidden="true" />}
            onClick={handleAdd}
            disabled={isSubmitting}
            className="w-full cursor-pointer"
          >
            Add another reference
          </Button>
        ) : null}
      </div>
    </FormDrawer>
  );
};

ProfessionalReferencesEditDrawer.propTypes = {
  open: PropTypes.bool,
  onClose: PropTypes.func,
  initialReferences: PropTypes.array,
  focusIndex: PropTypes.number,
  onSaveSuccess: PropTypes.func,
};

export default ProfessionalReferencesEditDrawer;
