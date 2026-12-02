import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import useOnboardingStore, {
  useProfileMutation,
  useWorkHistoryMutation,
  useOnboardingQuery,
} from '../../stores/useOnboardingStore';
import { shallow } from 'zustand/shallow';
import { ArrowRight, X } from 'lucide-react';
import { Button } from '../ui/button/button';
import { StatusBanner } from '../ClientComponents/ClientSettings/SettingsPrimitives';
import { stableSerialize } from '../../utils/onboardingDirty';
import { DATE_ORDER_MESSAGE, jobDateIssue } from '../WorkerJobExperience/OnboardingJobExperience/jobDate';
import OnboardingJobExperience from '../WorkerJobExperience/OnboardingJobExperience/OnboardingJobExperience';
import { reflowJobDescriptionHtml } from '../../lib/documentOcr/mapCvOcrToProfile';
import { plainTextLength } from '../ui/rich-text/RichTextField';

import { ToastContainer, Slide } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import WorkerBiographySection from '../WorkerProfileOnboarding/WorkerBiographySection';
import LanguageSection from '../WorkerProfileOnboarding/LanguageSection';
import SkillsSection from '../WorkerProfileOnboarding/SkillsSection';
import ExpectedHourlyRate from '../WorkerProfileOnboarding/ExpectedHourlyRate';
import OnboardingCV from '../WorkerCv/OnboardingCV/onboardingCV';

const VALIDATION_RULES = {
  biography: {
    minLength: 0,
    maxLength: 1500,
    required: false,
  },
  expectedHourlyRate: {
    min: 20,
    max: 100,
    required: true,
  },
  skillTags: {
    minCount: 0,
    maxCount: 10,
    required: false,
  },
  languages: {
    minCount: 1,
    maxCount: 7,
    required: true,
  },
};

const emptyJob = () => ({
  title: '',
  company: '',
  startDate: null,
  endDate: null,
  currentlyWorking: false,
  current: false,
  description: '',
});

const isBlankJob = (job) => !String(job?.title || job?.position || '').trim()
  && !String(job?.company || '').trim();

const normalizeJob = (job) => ({
  ...job,
  title: job?.title || job?.position || '',
  company: job?.company || '',
  startDate: job?.startDate ? new Date(job.startDate) : null,
  endDate: job?.endDate ? new Date(job.endDate) : null,
  currentlyWorking: job?.currentlyWorking ?? job?.current ?? false,
  description: job?.description || '',
});

const startOfDay = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};

const jobSignature = (list) => stableSerialize((list || []).map((job) => ({
  title: String(job.title || job.position || '').trim(),
  company: String(job.company || '').trim(),
  current: Boolean(job.currentlyWorking || job.current),
  start: job.startDate ? new Date(job.startDate).getTime() : null,
  end: (job.currentlyWorking || job.current || !job.endDate) ? null : new Date(job.endDate).getTime(),
  description: String(job.description || '').trim(),
})));

const isEndBeforeStart = (job) => {
  if (!job || job.currentlyWorking || job.current) return false;
  const start = startOfDay(job.startDate);
  const end = startOfDay(job.endDate);
  return start != null && end != null && end < start;
};

const WorkerProfileForm = React.memo(() => {
  const [formErrors, setFormErrors] = useState({});
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const [languageValidation, setLanguageValidation] = useState({ isValid: false, error: null });
  const [skillsValidation, setSkillsValidation] = useState({ isValid: true, error: null });
  const [hourlyRateValidation, setHourlyRateValidation] = useState({ isValid: false, error: null });
  const [cvValidation, setCvValidation] = useState({ isValid: false, error: null });
  const [showErrorSummary, setShowErrorSummary] = useState(false);

  const profile = useOnboardingStore((state) => state.profile, shallow);
  const updateProfile = useOnboardingStore((state) => state.updateProfile);
  const nextStep = useOnboardingStore((state) => state.nextStep);
  const profileStepComplete = useOnboardingStore(
    (state) => state.profileCompleteness?.completedSections?.basicInfo
  );
  const jobsStepComplete = useOnboardingStore(
    (state) => state.profileCompleteness?.completedSections?.workHistory
  );
  const storedJobs = useOnboardingStore((state) => state.workHistory?.jobs, shallow);
  const updateWorkHistory = useOnboardingStore((state) => state.updateWorkHistory);
  const addJob = useOnboardingStore((state) => state.addJob);
  const removeJob = useOnboardingStore((state) => state.removeJob);

  const [jobs, setJobs] = useState([]);
  // Collapse by default so CV-filled roles can be reviewed as a list first.
  const [expandedJob, setExpandedJob] = useState(null);
  const [jobErrors, setJobErrors] = useState({});
  const jobsReadyRef = useRef(false);
  const jobsBaselineRef = useRef(null);

  const { mutate: saveProfile, isPending: isProfilePending, error } = useProfileMutation({
    advanceStep: false,
  });
  const { mutate: saveJobs, isPending: isJobsPending } = useWorkHistoryMutation({ mode: 'jobs' });
  const isPending = isProfilePending || isJobsPending;
  const { isLoading: isOnboardingLoading } = useOnboardingQuery();
  const baselineRef = useRef(null);
  const hasHydratedRef = useRef(false);

  // Stable compare shape — no ephemeral CV/upload fields, sorted lists.
  const buildProfilePayload = useCallback((source) => {
    const languages = (source?.languages || [])
      .map((lang) => ({
        language:
          typeof lang.language === 'string'
            ? lang.language.trim()
            : (lang.language?.language || '').trim(),
        proficiency: lang.proficiency || '',
      }))
      .filter((lang) => lang.language)
      .sort((a, b) => (
        a.language.localeCompare(b.language)
        || String(a.proficiency).localeCompare(String(b.proficiency))
      ));

    const skillTags = [...(source?.skillTags || [])]
      .map((tag) => String(tag).trim())
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));

    const cv = source?.CV;
    return {
      biography: (source?.biography || '').trim(),
      skillTags,
      expectedHourlyRate: source?.expectedHourlyRate ?? null,
      languages,
      CV: cv
        ? {
          publicId: cv.publicId || null,
          url: cv.url || null,
          fileName: cv.fileName || cv.name || null,
        }
        : null,
    };
  }, []);

  useEffect(() => {
    if (hasHydratedRef.current || isOnboardingLoading) return;
    hasHydratedRef.current = true;
    const current = useOnboardingStore.getState().profile;
    baselineRef.current = stableSerialize(buildProfilePayload(current));
  }, [isOnboardingLoading, buildProfilePayload]);

  const ToastCloseButton = useCallback(({ closeToast }) => (
    <button
      type="button"
      aria-label="Close"
      onClick={closeToast}
      className="absolute right-2 top-2 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary"
    >
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
  ), []);

  const handleBiographyChange = useCallback((content) => {
    updateProfile({ biography: content });
  }, [updateProfile]);

  const getPlainTextLength = useCallback((html) => {
    if (!html || typeof html !== 'string') return 0;
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = html;
    return (tempDiv.textContent || tempDiv.innerText || '').trim().length;
  }, []);

  const validateField = useCallback((fieldName, value) => {
    const errors = {};

    switch (fieldName) {
      case 'biography':
        if (value && typeof value === 'string') {
          const plainTextLength = getPlainTextLength(value);
          if (plainTextLength > VALIDATION_RULES.biography.maxLength) {
            errors.biography = `Professional summary must not exceed ${VALIDATION_RULES.biography.maxLength} characters`;
          }
        }
        break;

      case 'expectedHourlyRate':
        if (!hourlyRateValidation.isValid && hourlyRateValidation.error) {
          errors.expectedHourlyRate = hourlyRateValidation.error;
        }
        break;

      case 'skillTags':
        if (!skillsValidation.isValid && skillsValidation.error) {
          errors.skillTags = skillsValidation.error;
        }
        break;

      case 'languages':
        if (!languageValidation.isValid && languageValidation.error) {
          errors.languages = languageValidation.error;
        }
        break;

      case 'CV': {
        const hasCV = value && (
          (typeof value === 'object' && value.url && value.publicId) ||
          (typeof value === 'string' && value.trim().length > 0)
        );
        if (!hasCV) {
          errors.CV = 'CV is required';
        }
        break;
      }

      default:
        break;
    }

    return errors;
  }, [languageValidation, hourlyRateValidation, skillsValidation, getPlainTextLength]);

  const validateForm = useCallback(() => {
    const allErrors = {
      ...validateField('biography', profile.biography || ''),
      ...validateField('expectedHourlyRate', profile.expectedHourlyRate),
      ...validateField('skillTags', profile.skillTags || []),
      ...validateField('languages', profile.languages || []),
      ...validateField('CV', profile.CV),
    };

    setFormErrors(allErrors);
    return allErrors;
  }, [profile, validateField]);

  const validateSingleField = useCallback((fieldName, value) => {
    if (!hasAttemptedSubmit) return;

    const fieldErrors = validateField(fieldName, value);
    setFormErrors((prev) => ({
      ...prev,
      ...fieldErrors,
      ...(Object.keys(fieldErrors).length === 0 && { [fieldName]: undefined }),
    }));
  }, [hasAttemptedSubmit, validateField]);

  const handleLanguageValidationChange = useCallback((validation) => {
    setLanguageValidation(validation);
    setFormErrors((prev) => ({
      ...prev,
      languages: validation.error || undefined,
    }));
  }, []);

  const handleSkillsValidationChange = useCallback((validation) => {
    setSkillsValidation(validation);
    setFormErrors((prev) => ({
      ...prev,
      skillTags: validation.error || undefined,
    }));
  }, []);

  const handleHourlyRateValidationChange = useCallback((validation) => {
    setHourlyRateValidation(validation);
    setFormErrors((prev) => ({
      ...prev,
      expectedHourlyRate: validation.error || undefined,
    }));
  }, []);

  const handleCVValidationChange = useCallback(() => {
    const hasCV = profile.CV && (
      (typeof profile.CV === 'object' && profile.CV.url && profile.CV.publicId) ||
      (typeof profile.CV === 'string' && profile.CV.trim().length > 0)
    );

    const validation = {
      isValid: hasCV,
      error: hasCV ? null : 'CV is required',
    };

    setCvValidation(validation);
    setFormErrors((prev) => ({
      ...prev,
      CV: validation.error || undefined,
    }));
  }, [profile.CV]);

  useEffect(() => {
    const incoming = (storedJobs || []).map((job) => {
      const normalized = normalizeJob(job);
      return {
        ...normalized,
        description: reflowJobDescriptionHtml(normalized.description || ''),
      };
    }).filter((job) => !isBlankJob(job));
    if (!jobsReadyRef.current) {
      jobsReadyRef.current = true;
      const next = incoming.length ? incoming : [emptyJob()];
      jobsBaselineRef.current = jobSignature(next);
      setJobs(next);
      return;
    }
    setJobs((prev) => {
      if (!incoming.length || jobSignature(prev) === jobSignature(incoming)) return prev;
      return incoming;
    });
  }, [storedJobs]);

  const validateJobs = useCallback(() => {
    const errors = {};
    let firstJobErrorIndex = null;
    if (!jobs.length) {
      errors.jobs = 'At least one job is required';
      firstJobErrorIndex = 0;
    }
    jobs.forEach((job, index) => {
      if (!job.title || !job.title.trim()) {
        errors[`job${index}_title`] = 'Job title is required';
        if (firstJobErrorIndex === null) firstJobErrorIndex = index;
      }
      if (!job.company || !job.company.trim()) {
        errors[`job${index}_company`] = 'Company name is required';
        if (firstJobErrorIndex === null) firstJobErrorIndex = index;
      }
      if (!job.startDate) {
        errors[`job${index}_startDate`] = 'Start date is required';
        if (firstJobErrorIndex === null) firstJobErrorIndex = index;
      } else if (jobDateIssue(job.startDate)) {
        errors[`job${index}_startDate`] = jobDateIssue(job.startDate);
        if (firstJobErrorIndex === null) firstJobErrorIndex = index;
      }
      const isCurrent = job.currentlyWorking || job.current;
      if (!isCurrent && !job.endDate) {
        errors[`job${index}_endDate`] = 'End date is required for past jobs';
        if (firstJobErrorIndex === null) firstJobErrorIndex = index;
      } else if (!isCurrent && job.endDate && jobDateIssue(job.endDate)) {
        errors[`job${index}_endDate`] = jobDateIssue(job.endDate);
        if (firstJobErrorIndex === null) firstJobErrorIndex = index;
      }
      if (!isCurrent && job.startDate && job.endDate && isEndBeforeStart(job)) {
        errors[`job${index}_endDate`] = DATE_ORDER_MESSAGE;
        if (firstJobErrorIndex === null) firstJobErrorIndex = index;
      }
    });
    return { errors, firstJobErrorIndex };
  }, [jobs]);

  const handleUpdateJob = useCallback((index, field, value) => {
    // Keep edits in local state only. Writing the Zustand store inside setJobs
    // re-triggers the storedJobs sync + Quill onChange and causes max update depth.
    // Persist happens on Continue via updateWorkHistory + saveJobs.
    setJobs((prev) => {
      const next = [...prev];
      const updated = { ...next[index], [field]: value };
      if (field === 'currentlyWorking') {
        updated.current = Boolean(value);
        if (value) updated.endDate = null;
      }
      next[index] = updated;
      return next;
    });
    setJobErrors((prev) => {
      const next = { ...prev };
      delete next[`job${index}_${field}`];
      if (field === 'currentlyWorking' && value) delete next[`job${index}_endDate`];
      return next;
    });
  }, []);

  const handleAddJob = useCallback(() => {
    const job = emptyJob();
    addJob(job);
    setJobs((prev) => {
      const next = [...prev, job];
      setExpandedJob(next.length - 1);
      return next;
    });
  }, [addJob]);

  const handleRemoveJob = useCallback((index) => {
    removeJob(index);
    setJobs((prev) => {
      const next = prev.filter((_, itemIndex) => itemIndex !== index);
      return next.length ? next : [emptyJob()];
    });
    setExpandedJob(null);
  }, [removeJob]);

  const formatDateForInput = (dateValue) => {
    if (!dateValue) return '';
    if (typeof dateValue === 'string' && dateValue.match(/^\d{4}-\d{2}-\d{2}$/)) return dateValue;
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) return '';
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  };

  const handleSubmit = useCallback((e) => {
    e.preventDefault();
    setHasAttemptedSubmit(true);

    const errors = validateForm();
    const { errors: nextJobErrors, firstJobErrorIndex } = validateJobs();
    const errorMessages = [
      ...Object.values(errors).filter(Boolean),
      ...Object.values(nextJobErrors).filter(Boolean),
    ];
    setJobErrors(nextJobErrors);
    if (firstJobErrorIndex !== null) setExpandedJob(firstJobErrorIndex);

    if (errorMessages.length > 0) {
      setShowErrorSummary(true);
      setTimeout(() => {
        const errorSummary = document.getElementById('error-summary');
        if (errorSummary) {
          errorSummary.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
      return;
    }

    setShowErrorSummary(false);

    const payload = buildProfilePayload(profile);
    const jobsPayload = jobs.map((job) => ({
      title: (job.title || '').trim(),
      company: (job.company || '').trim(),
      location: job.location ? String(job.location).trim() : '',
      startDate: job.startDate,
      endDate: (job.currentlyWorking || job.current) ? null : job.endDate,
      current: Boolean(job.currentlyWorking || job.current),
      description: job.description ? String(job.description).trim() : '',
    }));
    const profileUnchanged = Boolean(
      profileStepComplete
      && baselineRef.current
      && stableSerialize(payload) === baselineRef.current
    );
    const jobsUnchanged = Boolean(
      jobsStepComplete
      && jobsBaselineRef.current
      && jobSignature(jobsPayload) === jobsBaselineRef.current
    );

    const advance = () => nextStep();
    const persistJobs = () => {
      if (jobsUnchanged) {
        advance();
        return;
      }
      updateWorkHistory({ jobs: jobsPayload });
      saveJobs({ jobs: jobsPayload }, {
        onSuccess: (data) => {
          if (data?.success) {
            jobsBaselineRef.current = jobSignature(jobsPayload);
            advance();
          }
        },
      });
    };

    if (profileUnchanged) {
      persistJobs();
      return;
    }

    saveProfile(
      {
        ...profile,
        biography: (profile.biography || '').trim(),
      },
      {
        onSuccess: (data) => {
          if (data?.success) {
            baselineRef.current = stableSerialize(payload);
            hasHydratedRef.current = true;
            persistJobs();
          }
        },
      }
    );
  }, [
    profile,
    jobs,
    saveProfile,
    saveJobs,
    validateForm,
    validateJobs,
    buildProfilePayload,
    profileStepComplete,
    jobsStepComplete,
    nextStep,
    updateWorkHistory,
  ]);

  const validationErrors = useMemo(() => {
    const errors = [];
    if (!hourlyRateValidation.isValid && hourlyRateValidation.error) {
      errors.push({ field: 'Expected Hourly Rate', message: hourlyRateValidation.error });
    }
    if (!skillsValidation.isValid && skillsValidation.error) {
      errors.push({ field: 'Skills', message: skillsValidation.error });
    }
    if (!languageValidation.isValid && languageValidation.error) {
      errors.push({ field: 'Languages', message: languageValidation.error });
    }
    if (!cvValidation.isValid && cvValidation.error) {
      errors.push({ field: 'CV', message: cvValidation.error });
    }
    if (formErrors.biography) {
      errors.push({ field: 'Professional Summary', message: formErrors.biography });
    }
    return errors;
  }, [hourlyRateValidation, skillsValidation, languageValidation, cvValidation, formErrors.biography]);

  const hasCvReviewData = useMemo(() => {
    if (!profile?.CV) return false;
    const hasSkills = Array.isArray(profile.skillTags) && profile.skillTags.length > 0;
    const hasSummary = plainTextLength(profile.biography || '') > 0;
    const hasJobs = jobs.some((job) => !isBlankJob(job));
    return hasSkills || hasSummary || hasJobs;
  }, [profile?.CV, profile?.skillTags, profile?.biography, jobs]);

  const biographyHasContent = plainTextLength(profile.biography || '') > 0;

  useEffect(() => {
    setFormErrors({});
    handleCVValidationChange();
    // Mount-only, matching the previous form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    handleCVValidationChange();
  }, [profile.CV, handleCVValidationChange]);

  return (
    <form onSubmit={handleSubmit} noValidate className="flex w-full min-w-0 flex-col gap-6">
      <ToastContainer
        position="top-center"
        autoClose={3000}
        hideProgressBar={false}
        newestOnTop
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        transition={Slide}
        closeButton={<ToastCloseButton />}
        limit={1}
        draggableDirection="x"
        theme="colored"
        style={{ zIndex: 1400 }}
      />

      {error ? (
        <p role="alert" className="text-body-sm text-fg-error">
          {error.response?.data?.message || 'An error occurred while saving your profile. Please try again.'}
        </p>
      ) : null}

      {hasCvReviewData ? (
        <StatusBanner variant="info" title="Review details from your CV">
          We filled skills, summary, and work experience from your resume. Check each section and
          edit anything that looks off before continuing.
        </StatusBanner>
      ) : null}

      <div className="flex min-w-0 w-full flex-col gap-5">
        <section
          id="cv-section"
          className="rounded-md border border-border-default bg-bg-primary px-4 py-5 sm:px-5"
          aria-labelledby="cv-heading"
        >
          <OnboardingCV cvError={hasAttemptedSubmit ? formErrors.CV : null} />
        </section>

        <section
          id="hourly-rate-section"
          className="rounded-md border border-border-default bg-bg-primary px-4 py-5 sm:px-5"
          aria-labelledby="hourly-rate-heading"
        >
          <ExpectedHourlyRate
            disabled={isPending}
            onValidationChange={handleHourlyRateValidationChange}
            showErrors={hasAttemptedSubmit}
          />
        </section>

        <section
          id="skills-section"
          className="rounded-md border border-border-default bg-bg-primary px-4 py-5 sm:px-5"
          aria-labelledby="skills-heading"
        >
          <SkillsSection
            disabled={isPending}
            onValidationChange={handleSkillsValidationChange}
            showErrors={hasAttemptedSubmit}
          />
        </section>

        <section
          id="languages-section"
          className="rounded-md border border-border-default bg-bg-primary px-4 py-5 sm:px-5"
          aria-labelledby="languages-heading"
        >
          <LanguageSection
            disabled={isPending}
            onValidationChange={handleLanguageValidationChange}
            showErrors={hasAttemptedSubmit}
          />
        </section>

        <section
          id="biography-section"
          className="rounded-md border border-border-default bg-bg-primary px-4 py-5 sm:px-5"
          aria-labelledby="biography-heading"
        >
          <WorkerBiographySection
            value={profile.biography || ''}
            onChange={handleBiographyChange}
            error={formErrors.biography}
            disabled={isPending}
            description={
              biographyHasContent
                ? 'Review the summary taken from your CV. Shorten or rewrite it so it matches how you want clients to see you.'
                : undefined
            }
            maxLength={VALIDATION_RULES.biography.maxLength}
            minLength={VALIDATION_RULES.biography.minLength}
          />
        </section>

        <section
          className="rounded-md border border-border-default bg-bg-primary px-4 py-5 sm:px-5"
          aria-labelledby="work-experience-heading"
        >
          <OnboardingJobExperience
            jobs={jobs}
            formErrors={jobErrors}
            expandedJob={expandedJob}
            onAddJob={handleAddJob}
            onRemoveJob={handleRemoveJob}
            onUpdateJob={handleUpdateJob}
            onToggleExpandJob={(index) => setExpandedJob((current) => (current === index ? null : index))}
            formatDateForInput={formatDateForInput}
          />
        </section>
      </div>

      {showErrorSummary && validationErrors.length > 0 ? (
        <p id="error-summary" role="alert" className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-3 text-body-sm text-fg-error">
          {validationErrors.map((err) => err.message).join(' · ')}
        </p>
      ) : null}

      <div className="flex flex-col gap-3 border-t border-border-strong pt-6 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <p id="submit-help" className="text-body-sm text-fg-secondary">
          Your information is secure and will only be shared with potential clients.
        </p>
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full cursor-pointer sm:w-auto sm:shrink-0"
          loading={isPending}
          disabled={isPending}
          trailingIcon={isPending ? null : <ArrowRight aria-hidden="true" />}
          aria-describedby="submit-help"
        >
          {isPending ? 'Saving your profile' : 'Continue to availability'}
        </Button>
      </div>
    </form>
  );
});

WorkerProfileForm.displayName = 'WorkerProfileForm';
export default WorkerProfileForm;
