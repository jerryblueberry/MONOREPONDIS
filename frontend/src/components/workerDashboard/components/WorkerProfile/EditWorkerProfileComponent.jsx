import { useState, useEffect, useCallback, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { Check } from 'lucide-react';
import { CurrencyField, EmailField, PhoneNumberField, TextField, phoneFieldError, toE164 } from '../../../ui/fields';
import RichTextField, { plainTextLength } from '../../../ui/rich-text/RichTextField';
import api from '../../../../api/axios';
import { Badge } from '../../../ui/badge';
import { Button } from '../../../ui/button/button';
import { FormDrawer } from '../../../ui/dialog';
import ProfileLanguagesField, {
  languagesEqual,
  normalizeLanguages,
  MIN_LANGUAGES,
} from './ProfileLanguagesField';
import ProfilePhotoField, {
  deleteCloudAsset,
  extractCloudinaryPublicId,
} from './ProfilePhotoField';

const MAX_BIOGRAPHY = 5000;
const MAX_SKILLS = 10;

const ONBOARDING_REQUIRED_MESSAGE = 'Please complete your onboarding before you edit your profile.';

const needsOnboardingMessage = (error) => {
  const data = error?.response?.data;
  if (data?.code === 'ONBOARDING_REQUIRED') return true;
  return /CV\.(fileType|fileName|publicId|url)/.test(data?.message || '');
};

const messageClass = {
  error: 'bg-bg-error-subtle text-fg-error',
  warning: 'bg-bg-warning-subtle text-fg-warning',
  success: 'bg-bg-success-subtle text-fg-success',
  info: 'bg-bg-secondary text-fg-secondary',
};

const EditWorkerProfileComponent = ({ open, onClose, user, onboardingData, onSuccess }) => {
  const queryClient = useQueryClient();
  const [formState, setFormState] = useState({});
  const [initialFormState, setInitialFormState] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [profilePicture, setProfilePicture] = useState({
    url: '',
    publicId: '',
    initialUrl: '',
    hasChanged: false,
  });
  const [biography, setBiography] = useState('');
  const [languages, setLanguages] = useState([]);
  const [initialLanguages, setInitialLanguages] = useState([]);
  const [phoneCountry, setPhoneCountry] = useState('AU');

  useEffect(() => {
    if (!open || !user || !onboardingData) return;
    const storedPhone = user?.phone || '';
    const parsedPhone = parsePhoneNumberFromString(storedPhone);
    const country = parsedPhone?.country || 'AU';
    setPhoneCountry(country);
    const initialState = {
      firstName: user?.firstName || '',
      lastName: user?.lastName || '',
      phone: parsedPhone?.isValid() ? parsedPhone.formatNational() : storedPhone,
      expectedHourlyRate: onboardingData?.data?.profile?.expectedHourlyRate || 0,
      skills: onboardingData?.data?.profile?.skillTags?.join(', ') || '',
      newSkill: '',
    };
    const initialBiography = onboardingData?.data?.profile?.biography || '';
    const nextLanguages = normalizeLanguages(onboardingData?.data?.profile?.languages);
    const photoUrl = user?.profilePicture || user?.profilepicture || onboardingData?.data?.profile?.profilePicture || '';
    setFormState(initialState);
    setInitialFormState(initialState);
    setBiography(initialBiography);
    setLanguages(nextLanguages);
    setInitialLanguages(nextLanguages);
    setProfilePicture({
      url: photoUrl,
      publicId: extractCloudinaryPublicId(photoUrl) || '',
      initialUrl: photoUrl,
      hasChanged: false,
    });
    setErrors({});
    setSnackbar({ open: false, message: '', severity: 'success' });
  }, [open, user, onboardingData]);

  const handleBiographyChange = useCallback((content) => {
    setBiography(content);
    if (errors.biography) setErrors((prev) => ({ ...prev, biography: '' }));
  }, [errors.biography]);

  const handleChange = useCallback((field, value) => {
    setFormState((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
  }, [errors]);

  const handlePhotoChange = useCallback((next) => {
    setProfilePicture((prev) => ({
      ...prev,
      url: next.url || '',
      publicId: next.publicId || '',
      hasChanged: Boolean(next.hasChanged),
    }));
  }, []);

  const addSkill = useCallback(() => {
    const newSkill = formState.newSkill?.trim();
    if (!newSkill) return;
    const currentSkills = formState.skills ? formState.skills.split(',').map((skill) => skill.trim()).filter(Boolean) : [];
    if (currentSkills.includes(newSkill)) {
      setErrors((prev) => ({ ...prev, newSkill: 'This skill is already listed' }));
      return;
    }
    if (currentSkills.length >= MAX_SKILLS) {
      setErrors((prev) => ({ ...prev, newSkill: 'You can add up to 10 skills' }));
      return;
    }
    const updatedSkills = currentSkills.length > 0 ? `${formState.skills}, ${newSkill}` : newSkill;
    setFormState((prev) => ({ ...prev, skills: updatedSkills, newSkill: '' }));
    setErrors((prev) => ({ ...prev, newSkill: '' }));
  }, [formState.newSkill, formState.skills]);

  const removeSkill = useCallback((skillToRemove) => {
    const currentSkills = formState.skills.split(',').map((skill) => skill.trim());
    setFormState((prev) => ({
      ...prev,
      skills: currentSkills.filter((skill) => skill !== skillToRemove).join(', '),
    }));
  }, [formState.skills]);

  const handleLanguagesChange = useCallback((next) => {
    setLanguages(next);
    if (errors.languages) setErrors((prev) => ({ ...prev, languages: '' }));
  }, [errors.languages]);

  const validateForm = useCallback(() => {
    const newErrors = {};
    if (!formState.firstName?.trim()) newErrors.firstName = 'First name is required';
    if (!formState.lastName?.trim()) newErrors.lastName = 'Last name is required';
    const phoneError = phoneFieldError(phoneCountry, formState.phone);
    if (phoneError) newErrors.phone = phoneError;
    if (formState.expectedHourlyRate < 0) newErrors.expectedHourlyRate = 'Hourly rate cannot be negative';
    if (plainTextLength(biography) > MAX_BIOGRAPHY) {
      newErrors.biography = `Biography cannot exceed ${MAX_BIOGRAPHY} characters`;
    }
    if (!languages.length || languages.length < MIN_LANGUAGES) {
      newErrors.languages = 'Add at least one language';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, [formState, biography, phoneCountry, languages]);

  const getChangedFields = useCallback(() => {
    const changedFields = {};
    ['firstName', 'lastName', 'expectedHourlyRate', 'skills'].forEach((key) => {
      if (formState[key] !== initialFormState[key]) changedFields[key] = formState[key];
    });
    const nextPhone = toE164(phoneCountry, formState.phone);
    const storedPhone = parsePhoneNumberFromString(String(user?.phone || '').trim());
    const storedE164 = storedPhone?.isValid() ? storedPhone.number : '';
    if (nextPhone && nextPhone !== storedE164) changedFields.phone = nextPhone;
    const initialBiography = onboardingData?.data?.profile?.biography || '';
    if (biography !== initialBiography) changedFields.biography = biography;
    if (!languagesEqual(languages, initialLanguages)) {
      changedFields.languages = languages;
    }
    return changedFields;
  }, [formState, initialFormState, biography, onboardingData, phoneCountry, user, languages, initialLanguages]);

  const profileReady = Boolean(
    onboardingData?.data?.profile?.CV?.url
    && onboardingData?.data?.profile?.CV?.publicId
    && onboardingData?.data?.profile?.CV?.fileName
    && onboardingData?.data?.profile?.CV?.fileType
  );

  const handleSave = async () => {
    if (onboardingData && !profileReady) {
      setSnackbar({ open: true, message: ONBOARDING_REQUIRED_MESSAGE, severity: 'error' });
      return;
    }
    if (!validateForm()) return;
    setIsLoading(true);
    try {
      const changedFields = getChangedFields();
      if (profilePicture.hasChanged) {
        changedFields.profilePicture = profilePicture.url || '';
      }
      if (Object.keys(changedFields).length === 0) {
        setSnackbar({ open: true, message: 'No changes to save', severity: 'info' });
        setIsLoading(false);
        return;
      }
      const previousPhotoId = extractCloudinaryPublicId(profilePicture.initialUrl);
      const response = await api.put('/onboarding/update-profile', changedFields);
      if (response.data.success) {
        if (
          profilePicture.hasChanged
          && previousPhotoId
          && previousPhotoId !== profilePicture.publicId
        ) {
          deleteCloudAsset(previousPhotoId);
        }
        setSnackbar({ open: true, message: 'Profile updated.', severity: 'success' });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['currentUser'] }),
          (async () => {
            const { refreshWorkerOverview } = await import('../../../../hooks/useOverview');
            await refreshWorkerOverview(queryClient);
          })(),
        ]);
        onSuccess?.(response.data);
        setTimeout(() => onClose(), 900);
      }
    } catch (error) {
      setSnackbar({
        open: true,
        message: needsOnboardingMessage(error)
          ? ONBOARDING_REQUIRED_MESSAGE
          : (error.response?.data?.message || 'Could not save your profile. Try again.'),
        severity: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = useCallback(() => {
    if (isLoading) return;
    const hasChanges = Object.keys(getChangedFields()).length > 0 || profilePicture.hasChanged;
    if (hasChanges) {
      if (!window.confirm('You have unsaved changes. Close without saving?')) return;
      if (
        profilePicture.hasChanged
        && profilePicture.publicId
        && profilePicture.publicId !== extractCloudinaryPublicId(profilePicture.initialUrl)
      ) {
        deleteCloudAsset(profilePicture.publicId);
      }
      onClose();
      return;
    }
    onClose();
  }, [isLoading, getChangedFields, profilePicture, onClose]);

  const currentSkills = useMemo(
    () => (formState.skills ? formState.skills.split(',').map((skill) => skill.trim()).filter(Boolean) : []),
    [formState.skills],
  );

  const initials = `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`.toUpperCase() || 'W';

  return (
    <FormDrawer
      open={open}
      onOpenChange={(next) => { if (!next) handleClose(); }}
      title="Edit profile"
      description="Update the details clients read before they accept a match."
      onClose={handleClose}
      closeDisabled={isLoading}
      banner={onboardingData && !profileReady ? (
        <p role="status" className="mx-4 mt-4 rounded-sm bg-bg-warning-subtle px-3 py-2 text-body-sm text-fg-warning sm:mx-6">
          {ONBOARDING_REQUIRED_MESSAGE}
        </p>
      ) : snackbar.open ? (
        <p role="alert" className={`mx-4 mt-4 rounded-sm px-3 py-2 text-body-sm sm:mx-6 ${messageClass[snackbar.severity] || messageClass.info}`}>
          {snackbar.message}
        </p>
      ) : null}
      footer={(
        <>
          <p className="text-body-sm text-fg-secondary">Required fields are marked.</p>
          <div className="grid grid-cols-2 gap-3">
            <Button type="button" variant="secondary" size="lg" onClick={handleClose} disabled={isLoading} className="w-full cursor-pointer">
              Cancel
            </Button>
            <Button type="button" variant="primary" size="lg" onClick={handleSave} loading={isLoading} leadingIcon={<Check aria-hidden="true" />} className="w-full cursor-pointer">
              Save changes
            </Button>
          </div>
        </>
      )}
    >
      <div className="flex flex-col">
        <section className="flex flex-col gap-5 pb-8" aria-labelledby="edit-profile-photo">
          <div>
            <h2 id="edit-profile-photo" className="text-body-md font-medium text-fg-primary">
              Profile photo
            </h2>
            <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
              A clear face photo helps clients recognise you.
            </p>
          </div>
          <ProfilePhotoField
            url={profilePicture.url}
            publicId={profilePicture.publicId}
            initials={initials}
            disabled={isLoading}
            onChange={handlePhotoChange}
            onStatus={setSnackbar}
          />
        </section>

        <section
          className="flex flex-col gap-5 border-t border-border-default py-8"
          aria-labelledby="edit-profile-details"
        >
          <div>
            <h2 id="edit-profile-details" className="text-body-md font-medium text-fg-primary">
              Personal details
            </h2>
            <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
              Name, contact, and the rate clients see on your profile.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="First name"
              required
              error={errors.firstName}
              value={formState.firstName || ''}
              onChange={(event) => handleChange('firstName', event.target.value)}
              disabled={isLoading}
              autoComplete="given-name"
            />
            <TextField
              label="Last name"
              required
              error={errors.lastName}
              value={formState.lastName || ''}
              onChange={(event) => handleChange('lastName', event.target.value)}
              disabled={isLoading}
              autoComplete="family-name"
            />
            <EmailField
              className="sm:col-span-2"
              label="Email"
              value={user?.email || ''}
              readOnly
            />
            <CurrencyField
              label="Hourly rate"
              error={errors.expectedHourlyRate}
              value={formState.expectedHourlyRate || ''}
              onChange={(event) => handleChange('expectedHourlyRate', parseFloat(event.target.value) || 0)}
              disabled={isLoading}
            />
            <PhoneNumberField
              label="Phone number"
              required
              error={errors.phone}
              country={phoneCountry}
              value={formState.phone || ''}
              disabled={isLoading}
              onCountryChange={(country) => {
                setPhoneCountry(country);
                const current = formState.phone || '';
                if (errors.phone || current.trim()) {
                  setErrors((prev) => ({ ...prev, phone: phoneFieldError(country, current) || undefined }));
                }
              }}
              onValueChange={(phone) => {
                handleChange('phone', phone);
                if (errors.phone) {
                  setErrors((prev) => ({ ...prev, phone: phoneFieldError(phoneCountry, phone) || undefined }));
                }
              }}
              onBlur={() => {
                const current = formState.phone || '';
                if (!current.trim()) return;
                setErrors((prev) => ({ ...prev, phone: phoneFieldError(phoneCountry, current) || undefined }));
              }}
            />
          </div>
        </section>

        <section
          className="flex flex-col gap-5 border-t border-border-default py-8"
          aria-labelledby="edit-profile-skills"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="edit-profile-skills" className="text-body-md font-medium text-fg-primary">
                Skills
              </h2>
              <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
                Support skills clients can match on when they search.
              </p>
            </div>
            <p className="shrink-0 pt-0.5 text-body-sm tabular-nums text-fg-secondary">
              {currentSkills.length} of {MAX_SKILLS}
            </p>
          </div>
          <div className="flex items-start gap-3">
            <TextField
              className="min-w-0 flex-1"
              label="Add a skill"
              error={errors.newSkill}
              value={formState.newSkill || ''}
              onChange={(event) => handleChange('newSkill', event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  addSkill();
                }
              }}
              disabled={isLoading || currentSkills.length >= MAX_SKILLS}
            />
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={addSkill}
              disabled={isLoading || !formState.newSkill?.trim() || currentSkills.length >= MAX_SKILLS}
              className="mt-[1.625rem] shrink-0 cursor-pointer"
            >
              Add
            </Button>
          </div>
          {currentSkills.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {currentSkills.map((skill) => (
                <li key={skill}>
                  <Badge
                    variant="gray"
                    size="lg"
                    fill="subtle"
                    dismissible
                    dismissLabel={`Remove ${skill}`}
                    onDismiss={() => removeSkill(skill)}
                  >
                    {skill}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body-sm text-fg-secondary">No skills added yet.</p>
          )}
        </section>

        <section className="border-t border-border-default py-8" aria-labelledby="edit-profile-languages">
          <ProfileLanguagesField
            value={languages}
            onChange={handleLanguagesChange}
            disabled={isLoading}
            error={errors.languages || ''}
            headingId="edit-profile-languages"
          />
        </section>

        <section
          className="flex flex-col gap-5 border-t border-border-default pt-8"
          aria-labelledby="edit-profile-biography"
        >
          <div>
            <h2 id="edit-profile-biography" className="text-body-md font-medium text-fg-primary">
              Biography
            </h2>
            <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
              A short introduction to how you work with clients.
            </p>
          </div>
          <RichTextField
            value={biography}
            onChange={handleBiographyChange}
            maxLength={MAX_BIOGRAPHY}
            disabled={isLoading}
            error={errors.biography || ''}
            placeholder="Write what clients should know about how you work."
            editorClassName="[&_.ql-editor]:min-h-36"
          />
        </section>
      </div>
    </FormDrawer>
  );
};

export default EditWorkerProfileComponent;
