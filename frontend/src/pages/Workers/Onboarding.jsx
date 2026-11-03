import React, { useEffect, useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import WorkerProfileForm from '../../components/workerForm/WorkerProfileForm';
import AvailabilityForm from '../../components/workerForm/AvailabilityForm';
import CertificationsForm from '../../components/workerForm/CertificationsForm';
import WorkHistoryForm from '../../components/workerForm/WorkHistoryForm';
import ProgressBar from '../../components/ui/ProgressBar';
import useOnboardingStore, {
  useOnboardingQuery,
  useCompleteOnboardingMutation,
} from '../../stores/useOnboardingStore';
import { Toaster, toast } from 'react-hot-toast';
import CertificateSecond from '../CertificateCheck/CertificateSecond';
import HealthInformation from '../../components/workerForm/HealthInformation';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { getCurrentUser } from '../../api/auth';
import WorkerNavbar from '../../components/Navbar/WorkerNavbar';

const Onboarding = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Add state to prevent UI flash for admins
  const [checkingRole, setCheckingRole] = useState(true);
  const [isFinishing, setIsFinishing] = useState(false);

  useEffect(() => {
    const checkAdmin = async () => {
      try {
        const user = await getCurrentUser();
        if (user.role === 'admin') {
          navigate('/admin-dashboard', { replace: true });
        }
      } catch (err) {
        // Optionally handle error (e.g., redirect to login)
      } finally {
        setCheckingRole(false);
      }
    };
    checkAdmin();
  }, [navigate]);

  // Keep scroll inside the page shell — avoid document-level overflow under the fixed navbar.
  useEffect(() => {
    const { documentElement, body } = document;
    const prevHtmlOverflow = documentElement.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    documentElement.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      documentElement.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
    };
  }, []);

  // Get state from store
  const currentStep = useOnboardingStore((state) => state.currentStep);
  const profileCompleteness = useOnboardingStore((state) => state.profileCompleteness);
  const resetStore = useOnboardingStore((state) => state.resetStore);
  const setStep = useOnboardingStore((state) => state.setStep);

  // Use TanStack Query for initial data fetching
  const {
    data: onboardingData,
    isLoading: isQueryLoading,
    error: queryError,
  } = useOnboardingQuery();

  useEffect(() => {
    const store = useOnboardingStore.getState();
    store.checkPersistence();
  }, []);

  const isHealthInfoComplete = (healthInfo) => {
    if (!healthInfo) return false;

    const requiredFields = [
      'hasWorkersCompensation',
      'hasMedicalConditions',
      'covidVaccinated',
      'fluVaccinated',
      'hasHealthClearance',
      'canLiftPatients',
      'hasMobilityIssues',
      'requiresSpecialAccommodation',
      'hasMentalHealthConcerns',
    ];

    // Check all required fields are present and not null/undefined
    const hasAllFields = requiredFields.every(
      (field) => healthInfo[field] !== null && healthInfo[field] !== undefined
    );

    // Check conditional requirements
    const conditionsMet =
      (!healthInfo.hasWorkersCompensation ||
        healthInfo.workersCompensationDetails) &&
      (!healthInfo.hasMedicalConditions ||
        healthInfo.medicalConditionsDescription) &&
      (!healthInfo.requiresSpecialAccommodation ||
        healthInfo.conditionsAffectingWork) &&
      (!healthInfo.hasMentalHealthConcerns ||
        healthInfo.mentalHealthImpactOnWork) &&
      (healthInfo.hasHealthClearance !== true || Boolean(healthInfo.healthClearanceDate));

    return hasAllFields && conditionsMet;
  };
  // Calculate completed steps and next available step
  const { completedSteps, nextAvailableStep } = useMemo(() => {
    const steps = [];
    let nextStep = 1;

    if (profileCompleteness.completedSections.basicInfo) {
      steps.push(1);
      nextStep = 2;
    }
    if (profileCompleteness.completedSections.workHistory) {
      steps.push(2);
      nextStep = 3;
    }
    if (profileCompleteness.completedSections.availability) {
      steps.push(3);
      nextStep = 4;
    }
    if (profileCompleteness.completedSections.certifications) {
      steps.push(4);
      nextStep = 5;
    }
    if (profileCompleteness.completedSections.healthInformation) {
      steps.push(5);
      nextStep = 6; // Profile is complete
    }

    return { completedSteps: steps, nextAvailableStep: nextStep };
  }, [profileCompleteness]);

  // Error handling
  const handleWorkHistoryError = useCallback((msg) => {
    toast.error(
      msg ||
        'Failed to save work history. Please check your data and try again.',
      {
        duration: 5000,
        position: 'top-right',
      }
    );
  }, []);

  // Completion mutation
  const { mutateAsync: completeOnboarding, isPending: isCompleting } =
    useCompleteOnboardingMutation();

  // Finish onboarding once — skip redundant complete/resume when already done
  // and health fields were unchanged. Always show one finishing spinner.
  const handleSubmitProfile = useCallback(async (result = {}) => {
    const healthSkipped = Boolean(result?.skipped);
    setIsFinishing(true);
    try {
      const alreadyComplete = Boolean(
        onboardingData?.data?.profile?.onboardingComplete
        || useOnboardingStore.getState().onboardingCompleted
      );

      if (alreadyComplete && healthSkipped) {
        const { refreshWorkerOverview } = await import('../../hooks/useOverview');
        await refreshWorkerOverview(queryClient, { invalidateOnboarding: false });
        navigate('/overview', { replace: true });
        return;
      }

      if (alreadyComplete) {
        navigate('/overview', { replace: true });
        return;
      }

      await completeOnboarding();
      navigate('/overview', { replace: true });
    } catch (error) {
      handleWorkHistoryError(error.message);
    } finally {
      setIsFinishing(false);
    }
  }, [
    completeOnboarding,
    navigate,
    handleWorkHistoryError,
    onboardingData,
    queryClient,
  ]);

  // Auth redirect effect
  useEffect(() => {
    if (queryError?.response?.status === 401) {
      navigate('/', { state: { requiresAuth: true, returnTo: '/onboarding' } });
    }
  }, [queryError, navigate]);

  // Handle new user state - runs once
  useEffect(() => {
    if (!isQueryLoading && onboardingData?.isNewUser) {
      resetStore();
    }
  }, [isQueryLoading, onboardingData, resetStore]);

  // Handle step click from progress bar
  const handleStepClick = useCallback((stepNumber) => {
    // Only allow navigation to:
    // 1. Completed steps
    // 2. Current step
    // 3. Next available step
    if (
      completedSteps.includes(stepNumber) ||
      stepNumber === currentStep ||
      stepNumber === nextAvailableStep
    ) {
      setStep(stepNumber);
    }
  }, [completedSteps, currentStep, nextAvailableStep, setStep]);

  const stepMeta = useMemo(() => ({
    1: {
      title: 'Create your professional profile',
      description: 'Share your skills, experience, and expected rate to help clients understand what you offer.',
    },
    2: {
      title: 'Add your work history',
      description: 'List your roles and professional references so employers can verify your experience.',
    },
    3: {
      title: 'Set your availability',
      description: 'Choose your working hours, location, and travel radius so the right shifts find you.',
    },
    4: {
      title: 'Add your certifications',
      description: 'Upload the credentials clients need before they can offer you work.',
    },
    5: {
      title: 'Complete your health information',
      description: 'Provide the health details required for safe care work.',
    },
  }), []);

  // Define components once outside render
  const stepComponents = useMemo(
    () => ({
      1: <WorkerProfileForm />,
      2: <WorkHistoryForm onNextStep={() => setStep(3)} />,
      3: <AvailabilityForm />,
      4: (
        <CertificateSecond
          initialStep={
            onboardingData?.data?.profile?.residencyStatus &&
            onboardingData?.data?.profile?.certifications &&
            onboardingData?.data?.profile?.certifications.length > 0
              ? 2 // Go directly to Review & Submit
              : 0 // Start at Residency Status
          }
        />
      ),
      5: (
        <HealthInformation
          onComplete={handleSubmitProfile}
          onError={handleWorkHistoryError}
        />
      ),
    }),
    [handleSubmitProfile, handleWorkHistoryError, setStep, onboardingData]
  );

  const activeMeta = stepMeta[currentStep] || {};

  // Optional loading state for admin check
  if (checkingRole) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg-secondary">
        <LoadingSpinner
          size="lg"
          showLogo={true}
          text="Checking user role..."
          fullPage={true}
          variant="gradient"
        />
      </div>
    );
  }

  if (isQueryLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg-secondary">
        <LoadingSpinner
          size="lg"
          showLogo={true}
          text="Loading your profile..."
          fullPage={true}
          variant="gradient"
        />
      </div>
    );
  }

  if (queryError && !isQueryLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg-secondary px-4">
        <div className="max-w-md text-center">
          <h1 className="text-display-xs font-semibold text-fg-primary">Could not load your profile</h1>
          <p className="mt-2 text-body-sm text-fg-secondary">
            {queryError.response?.data?.message || 'Failed to load your profile. Refresh the page and try again.'}
          </p>
        </div>
      </div>
    );
  }

  const showFinishingOverlay = isFinishing || isCompleting;

  return (
    <>
      <Toaster position="top-right" />
      <WorkerNavbar withSidebar={false} />
      <div className="flex h-dvh max-h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <main className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-8 pt-6 sm:px-6 lg:px-8">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
            <ProgressBar
              currentStep={currentStep}
              totalSteps={5}
              title={activeMeta.title}
              description={activeMeta.description}
              steps={[
                { label: 'Profile', completed: completedSteps.includes(1) },
                { label: 'Work History', completed: completedSteps.includes(2) },
                { label: 'Availability', completed: completedSteps.includes(3) },
                { label: 'Certifications', completed: completedSteps.includes(4) },
                { label: 'Health Info', completed: completedSteps.includes(5) },
              ]}
              variant="primary"
              animated={true}
              onStepClick={handleStepClick}
              completedSteps={completedSteps}
              nextAvailableStep={nextAvailableStep}
              className="shrink-0 border-b border-border-strong pb-6"
            />
            <div className="min-w-0 w-full">
              {stepComponents[currentStep] || <p className="text-body-sm text-fg-secondary">Unknown step</p>}
            </div>
          </div>
        </main>
      </div>
      {showFinishingOverlay ? (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-bg-secondary/80">
          <LoadingSpinner
            size="lg"
            showLogo={true}
            text="Finishing your profile…"
            fullPage={false}
            variant="gradient"
          />
        </div>
      ) : null}
    </>
  );
};

export default React.memo(Onboarding);
