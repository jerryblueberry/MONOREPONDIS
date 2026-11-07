import React, { useState, useEffect, useCallback, useRef } from 'react';
import { formatAuInternational } from '../../utils/phone';
import { phoneFieldError, splitStoredPhone, toE164 } from '../ui/fields/PhoneField';
import { DATE_ORDER_MESSAGE, jobDateIssue } from '../WorkerJobExperience/OnboardingJobExperience/jobDate';
import { useWorkHistoryMutation } from '../../stores/useOnboardingStore';
import useOnboardingStore from '../../stores/useOnboardingStore';
import { shallow } from 'zustand/shallow';
import { Toaster, toast } from 'react-hot-toast';
import { deleteCloudinaryImage } from '../../api/cloudinary';
import OnboardingJobExperience from '../WorkerJobExperience/OnboardingJobExperience/OnboardingJobExperience';
import WorkerOnboardingReferences from '../WorkerReferences/workerOnboardingReferences/workerOnboardingReferences';
import { Button } from '../ui/button/button';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { stableSerialize } from '../../utils/onboardingDirty';

const startOfDay = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};

const isEndBeforeStart = (job) => {
  if (!job || job.currentlyWorking || job.current) return false;
  const start = startOfDay(job.startDate);
  const end = startOfDay(job.endDate);
  return start != null && end != null && end < start;
};

const WorkHistoryForm = ({ onNextStep, section = 'references' }) => {
  const workHistory = useOnboardingStore((state) => state.workHistory, shallow);
  const prevStep = useOnboardingStore((state) => state.prevStep);
  const sectionComplete = useOnboardingStore((state) => (
    section === 'references'
      ? state.profileCompleteness?.completedSections?.references
      : state.profileCompleteness?.completedSections?.workHistory
  ));

  const updateWorkHistory = useOnboardingStore(
    (state) => state.updateWorkHistory
  );
  const addJob = useOnboardingStore((state) => state.addJob);
  const removeJob = useOnboardingStore((state) => state.removeJob);

  // Setup mutation for API interaction
  const { mutate: saveWorkHistory, isPending } = useWorkHistoryMutation({
    mode: section === 'references' ? 'references' : 'jobs',
  });
  const baselineRef = useRef(null);

  // Local state for form management
  const [localWorkHistory, setLocalWorkHistory] = useState({
    jobs: [],
    noWorkHistory: false,
    references: [],
  });
  const [expandedJob, setExpandedJob] = useState(null);
  const [expandedReference, setExpandedReference] = useState(null);
  const [formErrors, setFormErrors] = useState({});

  // SaaS-Level Best Practice: Initialize with ONLY ONE job for initial state
  // This ensures clean UI - only one card shows initially, regardless of store/API/localStorage state
  const [hasInitializedFromStore, setHasInitializedFromStore] = useState(false);

  const buildWorkHistoryPayload = useCallback((source) => {
    const history = source || localWorkHistory;
    return {
      jobs: (history.jobs || []).map((job) => ({
        title: job.title,
        company: job.company,
        startDate: job.startDate,
        endDate: job.endDate,
        current: job.currentlyWorking || job.current || false,
        description: job.description || '',
      })),
      noWorkHistory: history.noWorkHistory,
      references: (history.references || []).map((ref) => {
        const { country, national } = splitStoredPhone(ref.phone, ref.phoneCountry);
        return {
          name: (ref.name || '').trim(),
          position: (ref.position || '').trim(),
          company: ref.company ? ref.company.trim() : '',
          phone: toE164(country, national) || '',
          email: ref.email ? ref.email.trim().toLowerCase() : '',
        };
      }),
    };
  }, [localWorkHistory]);
  
  useEffect(() => {
    const storeReferences = [...(workHistory?.references || [])];
    const storeJobs = workHistory?.jobs || [];
    const meaningfulReferences = storeReferences.some(
      (reference) => reference?.name || reference?.email || reference?.phone
    );

    if (!hasInitializedFromStore) {
      if (section === 'references') {
        while (storeReferences.length < 2) {
          storeReferences.push({
            name: '',
            company: '',
            phone: '',
            email: '',
            position: '',
          });
        }
      }

      const nextLocal = {
        jobs: (storeJobs.length ? storeJobs : [{
          title: '',
          company: '',
          startDate: '',
          endDate: '',
          currentlyWorking: false,
          description: '',
        }]).map((job) => ({
          ...job,
          title: job.title || job.position || '',
          startDate: job.startDate ? new Date(job.startDate) : null,
          endDate: job.endDate ? new Date(job.endDate) : null,
          currentlyWorking: job.currentlyWorking ?? job.current ?? false,
        })),
        noWorkHistory: workHistory?.noWorkHistory || false,
        references: storeReferences,
      };
      setLocalWorkHistory(nextLocal);
      baselineRef.current = stableSerialize(buildWorkHistoryPayload(nextLocal));
      setHasInitializedFromStore(true);
      return;
    }

    if (section === 'references' && meaningfulReferences) {
      setLocalWorkHistory((prev) => {
        const localBlank = (prev.references || []).every(
          (reference) => !reference?.name && !reference?.email && !reference?.phone
        );
        if (!localBlank) return prev;
        const nextReferences = storeReferences.slice(0, 2);
        while (nextReferences.length < 2) {
          nextReferences.push({
            name: '',
            company: '',
            phone: '',
            email: '',
            position: '',
          });
        }
        const nextLocal = { ...prev, references: nextReferences };
        baselineRef.current = stableSerialize(buildWorkHistoryPayload(nextLocal));
        return nextLocal;
      });
    }
  }, [workHistory, hasInitializedFromStore, buildWorkHistoryPayload, section]);


  // Job management functions - SaaS-Level Best Practice
  const addNewJob = useCallback(() => {
    const newJob = {
      company: '',
      position: '',
      startDate: '',
      endDate: '',
      currentlyWorking: false,
      description: '',
    };

    // Add to store
    addJob(newJob);
    
    // Add to local state
    setLocalWorkHistory((prev) => ({
      ...prev,
      jobs: [...prev.jobs, newJob],
    }));

    // Best Practice: Don't auto-expand additional jobs
    // Only the first mandatory job should be expanded initially
    // User can manually expand additional jobs if needed
  }, [addJob]);

  const handleRemoveJob = useCallback(
    (index) => {
      removeJob(index);
      setLocalWorkHistory((prev) => ({
        ...prev,
        jobs: prev.jobs.filter((_, i) => i !== index),
      }));
      setExpandedJob(null);
      setFormErrors({});
    },
    [removeJob]
  );

  const handleUpdateJob = useCallback(
    (index, field, value) => {
      const updatedJobs = [...localWorkHistory.jobs];
      updatedJobs[index] = { ...updatedJobs[index], [field]: value };

      updateWorkHistory({
        ...localWorkHistory,
        jobs: updatedJobs,
      });

      setLocalWorkHistory((prev) => ({
        ...prev,
        jobs: updatedJobs,
      }));

      setFormErrors((prev) => {
        const next = { ...prev };
        const job = updatedJobs[index];
        const startKey = `job${index}_startDate`;
        const endKey = `job${index}_endDate`;

        if (field === 'startDate' || field === 'endDate' || field === 'currentlyWorking') {
          if (next[startKey] === DATE_ORDER_MESSAGE) delete next[startKey];
          if (next[endKey] === DATE_ORDER_MESSAGE) delete next[endKey];
          if (job.currentlyWorking || job.current) delete next[endKey];
          if (field === 'startDate' && job.startDate && next[startKey] === 'Start date is required') {
            delete next[startKey];
          }
          if (field === 'endDate' && job.endDate && next[endKey] === 'End date is required for past jobs') {
            delete next[endKey];
          }
          if (isEndBeforeStart(job)) {
            next[endKey] = DATE_ORDER_MESSAGE;
          }
          return next;
        }

        if (next[`job${index}_${field}`]) delete next[`job${index}_${field}`];
        return next;
      });
    },
    [updateWorkHistory, localWorkHistory]
  );

  


  // References management
  // const handleHasReferencesChange = useCallback(
  //   (value) => {
  //     // Create a copy of the current state to modify
  //     const updatedWorkHistory = { ...localWorkHistory };
  //     updatedWorkHistory.hasReferences = value;

  //     // If toggling to "yes" and no references exist, create an empty one
  //     if (
  //       value === 'yes' &&
  //       (!updatedWorkHistory.references ||
  //         updatedWorkHistory.references.length === 0)
  //     ) {
  //       updatedWorkHistory.references = [
  //         {
  //           name: '',
  //           company: '',
  //           phone: '',
  //           email: '',
  //         },
  //       ];
  //     }

  //     // If toggling to "no", clear any references but keep the array
  //     if (value === 'no') {
  //       updatedWorkHistory.references = [];
  //     }

  //     // Update both the global store and local state
  //     updateWorkHistory(updatedWorkHistory);
  //     setLocalWorkHistory(updatedWorkHistory);

  //     // Auto-expand the first reference when adding and choosing "yes"
  //     if (value === 'yes' && updatedWorkHistory.references.length > 0) {
  //       setTimeout(() => {
  //         setExpandedReference(0);
  //       }, 100);
  //     } else {
  //       // Clear expanded reference when choosing "no"
  //       setExpandedReference(null);
  //     }
  //   },
  //   [updateWorkHistory, localWorkHistory]
  // );

  const handleUpdateReference = useCallback(
    (index, field, value) => {
      const patch = field !== null && typeof field === 'object' ? field : { [field]: value };
      const updatedReferences = [...localWorkHistory.references];
      updatedReferences[index] = {
        ...updatedReferences[index],
        ...patch,
      };

      updateWorkHistory({
        ...localWorkHistory,
        references: updatedReferences,
      });

      setLocalWorkHistory((prev) => ({
        ...prev,
        references: updatedReferences,
      }));

      // Field-level validation and error clearing
      setFormErrors((prev) => {
        const next = { ...prev };
        const ref = updatedReferences[index] || {};
        const emailOk = (val) => /^(?:[a-zA-Z0-9_'^&+\-])+(?:\.(?:[a-zA-Z0-9_'^&+\-])+)*@(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/.test(String(val || '').trim());
        const phoneParts = splitStoredPhone(ref.phone, ref.phoneCountry);
        const fieldValidMap = {
          name: !!(ref.name && String(ref.name).trim()),
          position: !!(ref.position && String(ref.position).trim()),
          company: !!(ref.company && String(ref.company).trim()),
          phone: Boolean(toE164(phoneParts.country, phoneParts.national)),
          email: !!(ref.email && emailOk(ref.email)),
        };
        const changed = typeof field === 'string' ? field : 'phone';
        if (fieldValidMap[changed]) {
          delete next[`ref${index}_${changed}`];
        }
        // If the reference is fully valid, clear all its field errors
        const allValid = Object.values(fieldValidMap).every(Boolean);
        if (allValid) {
          ['name','position','company','phone','email'].forEach((f) => delete next[`ref${index}_${f}`]);
        }
        // Clear generic count error if we now have exactly 2
        if (updatedReferences.length === 2) {
          delete next.references;
        }
        return next;
      });
    },
    [updateWorkHistory, localWorkHistory, formErrors]
  );

  const addReference = useCallback(() => {
    if (localWorkHistory.references.length >= 2) {
      setFormErrors((prev) => ({
        ...prev,
        refLimit: 'Maximum 2 references allowed',
      }));
      toast.error('Maximum 2 references allowed', {
        position: 'top-right',
      });
      return;
    }

    const newReference = {
      name: '',
      position: '',
      company: '',
      phone: '',
      email: '',
    };

    const updatedReferences = [...localWorkHistory.references, newReference];
    const updatedWorkHistory = {
      ...localWorkHistory,
      references: updatedReferences,
      hasReferences: 'yes', // Automatically set to yes when adding reference
    };

    updateWorkHistory(updatedWorkHistory);
    setLocalWorkHistory(updatedWorkHistory);

    // Clear any existing reference limit error
    setFormErrors((prev) => ({
      ...prev,
      refLimit: null,
      references: null,
    }));

    // Auto-expand the new reference
    setTimeout(() => {
      setExpandedReference(localWorkHistory.references.length);
      document
        .getElementById(`wh-ref-card-${localWorkHistory.references.length}`)
        ?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
    }, 100);
  }, [updateWorkHistory, localWorkHistory]);

  const removeReference = useCallback(
    (index) => {
      const updatedReferences = localWorkHistory.references.filter(
        (_, i) => i !== index
      );

      const updatedWorkHistory = {
        ...localWorkHistory,
        references: updatedReferences,
        // If no references left, set hasReferences to 'no'
        hasReferences:
          updatedReferences.length === 0
            ? 'no'
            : localWorkHistory.hasReferences,
      };

      updateWorkHistory(updatedWorkHistory);
      setLocalWorkHistory(updatedWorkHistory);

      setExpandedReference(null);
      setFormErrors((prev) => {
        const next = { ...prev };
        // Clear reference-related errors when removing
        Object.keys(next).forEach((k) => {
          if (k.startsWith('ref')) delete next[k];
        });
        next.refLimit = null;
        next.references = null;
        return next;
      });

      toast.success('Reference removed successfully', {
        position: 'top-right',
      });
    },
    [updateWorkHistory, localWorkHistory]
  );

  const updateReference = useCallback(
    (index, field, value) => {
      const updatedReferences = [...localWorkHistory.references];
      updatedReferences[index] = {
        ...updatedReferences[index],
        [field]: value,
      };

      const updatedWorkHistory = {
        ...localWorkHistory,
        references: updatedReferences,
      };

      updateWorkHistory(updatedWorkHistory);
      setLocalWorkHistory(updatedWorkHistory);

      // Check if all references are now complete and show success toast
      const allComplete = updatedReferences.every(ref => 
        ref.name && ref.position && ref.phone && ref.email
      );
      
      if (allComplete && updatedReferences.length === 2) {
        toast.success('All references completed! You can now proceed to the next step.', {
          position: 'top-right',
          duration: 3000,
          style: {
            background: '#4caf50',
            color: '#fff',
            fontWeight: '600',
          },
        });
      }
    },
    [updateWorkHistory, localWorkHistory]
  );

  // UI toggle functions
  const toggleExpandJob = useCallback(
    (index) => {
      setExpandedJob(expandedJob === index ? null : index);
    },
    [expandedJob]
  );

  const toggleExpandReference = useCallback(
    (index) => {
      setExpandedReference(expandedReference === index ? null : index);
    },
    [expandedReference]
  );

  // Form validation
  const validateForm = useCallback(() => {
    const errors = {};
    let isValid = true;
    let firstReferenceErrorIndex = null;
    let firstJobErrorIndex = null;
    let missingFields = [];

    // Validate work history
    if (section !== 'references') {
    if (!localWorkHistory.jobs || localWorkHistory.jobs.length === 0) {
      errors.jobs = 'At least one job is required';
      isValid = false;
    } else {
      localWorkHistory.jobs.forEach((job, index) => {
        if (!job.title || !job.title.trim()) {
          errors[`job${index}_title`] = 'Job title is required';
          isValid = false;
          if (firstJobErrorIndex === null) firstJobErrorIndex = index;
        }

        if (!job.company || !job.company.trim()) {
          errors[`job${index}_company`] = 'Company name is required';
          isValid = false;
          if (firstJobErrorIndex === null) firstJobErrorIndex = index;
        }

        if (!job.startDate) {
          errors[`job${index}_startDate`] = 'Start date is required';
          isValid = false;
          if (firstJobErrorIndex === null) firstJobErrorIndex = index;
        } else if (jobDateIssue(job.startDate)) {
          errors[`job${index}_startDate`] = jobDateIssue(job.startDate);
          isValid = false;
          if (firstJobErrorIndex === null) firstJobErrorIndex = index;
        }

        const isCurrentJob = job.currentlyWorking || job.current || false;

        if (!isCurrentJob && !job.endDate) {
          errors[`job${index}_endDate`] =
            'End date is required for past jobs';
          isValid = false;
          if (firstJobErrorIndex === null) firstJobErrorIndex = index;
        } else if (!isCurrentJob && job.endDate && jobDateIssue(job.endDate)) {
          errors[`job${index}_endDate`] = jobDateIssue(job.endDate);
          isValid = false;
          if (firstJobErrorIndex === null) firstJobErrorIndex = index;
        }

        if (
          !isCurrentJob
          && job.startDate
          && job.endDate
          && !jobDateIssue(job.startDate)
          && !jobDateIssue(job.endDate)
          && isEndBeforeStart(job)
        ) {
          errors[`job${index}_endDate`] = DATE_ORDER_MESSAGE;
          isValid = false;
          if (firstJobErrorIndex === null) firstJobErrorIndex = index;
        }
      });
    }
    }

    if (section !== 'jobs') {
    if (!localWorkHistory.references || localWorkHistory.references.length !== 2) {
      errors.references = 'Exactly two references are required';
      isValid = false;
      firstReferenceErrorIndex = 0;
    } else {
      // Duplicate detection across references (use normalized E.164 for phones)
      const emails = localWorkHistory.references.map(r => (r.email || '').trim().toLowerCase()).filter(Boolean);
      const phones = localWorkHistory.references.map((reference) => {
        const { country, national } = splitStoredPhone(reference.phone, reference.phoneCountry);
        return toE164(country, national) || '';
      }).filter(Boolean);
      const names = localWorkHistory.references.map(r => (r.name || '').trim().toLowerCase()).filter(Boolean);
      const hasDup = (arr) => new Set(arr).size !== arr.length;
      if (hasDup(emails)) {
        isValid = false;
        errors.references = errors.references || 'Duplicate reference emails are not allowed';
      }
      if (hasDup(phones)) {
        isValid = false;
        errors.references = errors.references || 'Duplicate reference phones are not allowed';
      }
      if (hasDup(names)) {
        isValid = false;
        errors.references = errors.references || 'Duplicate reference names are not allowed';
      }

      // Validate each reference with detailed field checking
      localWorkHistory.references.forEach((ref, index) => {
        const refNumber = index + 1;
        
        if (!ref.name || !ref.name.trim()) {
          errors[`ref${index}_name`] = 'Reference name is required';
          isValid = false;
          missingFields.push(`Reference ${refNumber} - Name`);
          if (firstReferenceErrorIndex === null) firstReferenceErrorIndex = index;
        }

        if (!ref.position || !ref.position.trim()) {
          errors[`ref${index}_position`] = 'Reference position is required';
          isValid = false;
          missingFields.push(`Reference ${refNumber} - Position`);
          if (firstReferenceErrorIndex === null) firstReferenceErrorIndex = index;
        }

        const phoneParts = splitStoredPhone(ref.phone, ref.phoneCountry);
        if (!phoneParts.national.trim()) {
          errors[`ref${index}_phone`] = 'Reference phone is required';
          isValid = false;
          missingFields.push(`Reference ${refNumber} - Phone`);
          if (firstReferenceErrorIndex === null) firstReferenceErrorIndex = index;
        } else if (!toE164(phoneParts.country, phoneParts.national)) {
          errors[`ref${index}_phone`] = phoneFieldError(phoneParts.country, phoneParts.national);
          isValid = false;
          missingFields.push(`Reference ${refNumber} - Phone (invalid format)`);
          if (firstReferenceErrorIndex === null) firstReferenceErrorIndex = index;
        }

        if (!ref.email || !ref.email.trim()) {
          errors[`ref${index}_email`] = 'Reference email is required';
          isValid = false;
          missingFields.push(`Reference ${refNumber} - Email`);
          if (firstReferenceErrorIndex === null) firstReferenceErrorIndex = index;
        } else if (!/^(?:[a-zA-Z0-9_'^&+\-])+(?:\.(?:[a-zA-Z0-9_'^&+\-])+)*@(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/.test(ref.email.trim())) {
          errors[`ref${index}_email`] = 'Please provide a valid email address';
          isValid = false;
          missingFields.push(`Reference ${refNumber} - Email (invalid format)`);
          if (firstReferenceErrorIndex === null) firstReferenceErrorIndex = index;
        }
      });
    }
    }

    setFormErrors(errors);
    
    // Expand the first reference card with an error
    if (firstReferenceErrorIndex !== null) {
      setExpandedReference(firstReferenceErrorIndex);
    }
    // Expand the first job card with an error
    if (firstJobErrorIndex !== null) {
      setExpandedJob(firstJobErrorIndex);
      // Best-effort scroll to the card if present
      setTimeout(() => {
        const el = document.getElementById(`wh-job-card-${firstJobErrorIndex}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 50);
    }

    // No immediate toasts here; we will show one combined toast in submit handler

    // Store first error key for submit handler to focus and toast
    const firstErrorKey = Object.keys(errors)[0] || null;
    return { isValid, firstErrorKey, errors };
  }, [localWorkHistory, section]);

  const handleSubmit = useCallback(
    (e) => {
      e.preventDefault();

      const { isValid, firstErrorKey, errors } = validateForm();
      if (!isValid) {
        toast.dismiss();
        // Build specific first error message
        const firstKey = firstErrorKey || Object.keys(errors)[0];
        let message = (firstKey && errors[firstKey]) || 'Please fix all validation errors before submitting';
        if (firstKey && !errors[firstKey]) {
          const friendly = firstKey
            .replace(/^ref(\d+)_/, (m, idx) => `Reference ${Number(idx) + 1} - `)
            .replace(/^job(\d+)_/, (m, idx) => `Job ${Number(idx) + 1} - `)
            .replace(/_/g, ' ')
            .replace('name', 'Full Name')
            .replace('position', 'Job Title')
            .replace('company', 'Company')
            .replace('phone', 'Phone')
            .replace('email', 'Email')
            .replace('title', 'Job Title')
            .replace('startDate', 'Start Date')
            .replace('endDate', 'End Date')
            .replace('description', 'Description');
          message = `Fix: ${friendly}`;
        }
        toast.error(message, {
          position: 'top-right',
          duration: 4500,
        });
        // Focus the field
        setTimeout(() => {
          const key = firstErrorKey || Object.keys(errors)[0];
          if (!key) return;
          let el = document.querySelector(`[name="${key}"]`);
          if (!el) el = document.getElementById(key);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.focus();
          }
        }, 50);
        return;
      }

      const formattedData = buildWorkHistoryPayload(localWorkHistory);

      // Completed step with no edits — advance without a redundant POST.
      if (
        sectionComplete
        && baselineRef.current
        && stableSerialize(formattedData) === baselineRef.current
      ) {
        onNextStep?.();
        return;
      }

      updateWorkHistory(formattedData);

      saveWorkHistory(formattedData, {
        onSuccess: (data) => {
          if (data.success) {
            baselineRef.current = stableSerialize(formattedData);
            toast.success(
              section === 'references' ? 'References saved successfully!' : 'Work history saved successfully!',
              {
                position: 'top-right',
              }
            );
            onNextStep?.(); // Move to next step only
          } else {
            const errorMsg =
              data.message ||
              'Please complete all required sections of your profile';
            toast.error(errorMsg, {
              position: 'top-right',
              duration: 5000,
            });
          }
        },
        onError: (error) => {
          const errorMsg =
            error.message || 'Failed to save work history. Please try again.';
          toast.error(errorMsg, {
            position: 'top-right',
            duration: 5000,
          });
        },
      });
    },
    [
      localWorkHistory,
      validateForm,
      saveWorkHistory,
      updateWorkHistory,
      onNextStep,
      buildWorkHistoryPayload,
      sectionComplete,
      section,
    ]
  );

  const formatDateForInput = (dateValue) => {
    if (!dateValue) return '';
    if (
      typeof dateValue === 'string' &&
      dateValue.match(/^\d{4}-\d{2}-\d{2}$/)
    ) {
      return dateValue;
    }
    const date = new Date(dateValue);
    return isNaN(date.getTime()) ? '' : date.toISOString().split('T')[0];
  };

  // Helper for Australian phone formatting and validation (shared utils) - memoized to avoid child re-renders
  const formatAustralianPhone = useCallback((input) => formatAuInternational(input), []);


  // Sort jobs: current jobs first, then by endDate/startDate descending
  const sortedJobs = React.useMemo(() => {
    return [...(localWorkHistory.jobs || [])].sort((a, b) => {
      // Current jobs first
      if ((a.currentlyWorking || a.current) && !(b.currentlyWorking || b.current)) return -1;
      if (!(a.currentlyWorking || a.current) && (b.currentlyWorking || b.current)) return 1;
      // Both current or both not current, compare endDate or startDate
      const aDate = a.endDate || a.startDate;
      const bDate = b.endDate || b.startDate;
      if (!aDate && !bDate) return 0;
      if (!aDate) return 1;
      if (!bDate) return -1;
      return new Date(bDate) - new Date(aDate); // Descending
    });
  }, [localWorkHistory.jobs]);

  

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-h-full w-full flex-1 flex-col gap-6">
      <Toaster position="top-right" />
      <div className="grid grid-cols-1 items-start gap-6">
        {section !== 'references' ? (
        <div className="min-w-0">
          <OnboardingJobExperience
            jobs={sortedJobs}
            formErrors={formErrors}
            expandedJob={expandedJob}
            onAddJob={addNewJob}
            onRemoveJob={handleRemoveJob}
            onUpdateJob={handleUpdateJob}
            onToggleExpandJob={toggleExpandJob}
            formatDateForInput={formatDateForInput}
          />
        </div>
        ) : null}
        {section !== 'jobs' ? (
        <div className="min-w-0">
          <WorkerOnboardingReferences
            references={localWorkHistory.references}
            formErrors={formErrors}
            expandedReference={expandedReference}
            onAddReference={addReference}
            onRemoveReference={removeReference}
            onUpdateReference={handleUpdateReference}
            onToggleExpandReference={toggleExpandReference}
            formatAustralianPhone={formatAustralianPhone}
            maxReferences={2}
          />
        </div>
        ) : null}
      </div>

      <div className="mt-auto flex flex-col-reverse gap-3 border-t border-border-default pt-6 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="w-full cursor-pointer sm:w-auto"
          leadingIcon={<ArrowLeft aria-hidden="true" />}
          onClick={prevStep}
          disabled={isPending}
        >
          Back
        </Button>
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full cursor-pointer sm:w-auto"
          loading={isPending}
          disabled={isPending}
          trailingIcon={isPending ? null : <ArrowRight aria-hidden="true" />}
        >
          {isPending
            ? (section === 'references' ? 'Saving references' : 'Saving work history')
            : (section === 'references' ? 'Next: Certifications' : 'Next: Availability')}
        </Button>
      </div>
    </form>
  );
};

export default React.memo(WorkHistoryForm);
