/**
 * Client onboarding shell — aligned with worker `/onboarding`.
 */

import React, { useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Toaster, toast } from 'react-hot-toast';
import WorkerNavbar from '../../../components/Navbar/WorkerNavbar';
import ProgressBar from '../../../components/ui/ProgressBar';
import LoadingSpinner from '../../../components/common/LoadingSpinner';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { formatApiError } from '../../../utils/errorFormatter';
import useClientOnboardingStore, {
  useClientOnboardingQuery,
} from '../../../stores/useClientOnboardingStore';
import ClientProfile from '../../../components/ClientComponents/ClientOnboarding/ClientProfile';

const STATUS_VARIANT = {
  draft: 'gray',
  unverified: 'warning',
  submitted: 'brand',
  verified: 'success',
  rejected: 'error',
  active: 'success',
};

const STATUS_LABEL = {
  draft: 'Draft',
  unverified: 'Unverified',
  submitted: 'Submitted',
  verified: 'Verified',
  rejected: 'Rejected',
  active: 'Active',
};

const ClientOnboarding = () => {
  const navigate = useNavigate();

  const currentStep = useClientOnboardingStore((state) => state.currentStep);
  const completedSteps = useClientOnboardingStore((state) => state.completedSteps);
  const onboarding = useClientOnboardingStore((state) => state.onboarding);
  const setStep = useClientOnboardingStore((state) => state.setStep);
  const resetStore = useClientOnboardingStore((state) => state.resetStore);

  const {
    data: onboardingData,
    isLoading: isQueryLoading,
    error: queryError,
  } = useClientOnboardingQuery();

  const profile = onboardingData?.data?.profile || null;
  const isNewUser = onboardingData?.isNewUser || false;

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

  useEffect(() => {
    useClientOnboardingStore.getState().checkPersistence();
  }, []);

  useEffect(() => {
    if (!isQueryLoading && isNewUser) resetStore();
  }, [isQueryLoading, isNewUser, resetStore]);

  useEffect(() => {
    if (!queryError) return;
    if (queryError?.response?.status === 401) {
      navigate('/client/login');
      return;
    }
    toast.error(formatApiError(queryError), {
      duration: 6000,
      style: { maxWidth: '500px', whiteSpace: 'pre-line' },
    });
  }, [queryError, navigate]);

  const nextAvailableStep = useMemo(() => {
    if (!completedSteps.includes(1)) return 1;
    if (onboarding?.canAddPreferences) return 2;
    return 1;
  }, [completedSteps, onboarding?.canAddPreferences]);

  const currentStatus = profile?.status || 'draft';
  const isProfileDeleted = profile?.isDeleted === true;
  const statusLabel = profile
    ? STATUS_LABEL[currentStatus] || currentStatus
    : 'Getting started';

  const handleStepClick = useCallback(
    (stepNumber) => {
      if (stepNumber === 1) {
        setStep(1);
        return;
      }
      if (stepNumber === 2) {
        if (onboarding?.isBasicInfoComplete && onboarding?.canAddPreferences) {
          navigate('/client/profile/preferences');
          return;
        }
        if (!onboarding?.isBasicInfoComplete) {
          toast.error('Please complete basic information first');
          return;
        }
        toast('Preferences are managed from your profile after onboarding');
      }
    },
    [setStep, onboarding, navigate],
  );

  const activeMeta = useMemo(
    () => ({
      title: 'Set up your client profile',
      description:
        'Account type and service address are required. Optional details can wait until after you finish.',
    }),
    [],
  );

  if (isQueryLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg-secondary">
        <LoadingSpinner
          size="lg"
          showLogo
          text="Loading your profile…"
          fullPage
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
          <p className="mt-2 whitespace-pre-line text-body-sm text-fg-secondary">
            {formatApiError(queryError)}
          </p>
          <Button
            type="button"
            variant="primary"
            className="mt-6 cursor-pointer"
            onClick={() => window.location.reload()}
          >
            Refresh
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <Toaster position="top-right" />
      <WorkerNavbar withSidebar={false} />
      <div className="flex h-dvh max-h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <main className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-28 pt-5 sm:px-6 lg:px-8">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            <ProgressBar
              currentStep={currentStep || 1}
              totalSteps={1}
              title={activeMeta.title}
              description={
                <span className="inline-flex flex-wrap items-center gap-2">
                  <span>{activeMeta.description}</span>
                  <Badge size="lg" variant={STATUS_VARIANT[currentStatus] || 'gray'}>
                    {statusLabel}
                  </Badge>
                </span>
              }
              steps={[{ label: 'Basic info', completed: completedSteps.includes(1) }]}
              variant="primary"
              animated
              onStepClick={handleStepClick}
              completedSteps={completedSteps.includes(1) ? [1] : []}
              nextAvailableStep={nextAvailableStep}
              className="shrink-0 border-b border-border-strong pb-5"
            />

            {isProfileDeleted ? (
              <div
                role="alert"
                className="rounded-md border border-border-error bg-bg-error-subtle px-5 py-4"
              >
                <h2 className="text-body-md font-medium text-fg-primary">Profile deactivated</h2>
                <p className="mt-1 text-body-sm text-fg-secondary">
                  Please contact support for assistance.
                  {profile?.deletedAt
                    ? ` Deactivated on ${new Date(profile.deletedAt).toLocaleDateString()}.`
                    : ''}
                </p>
              </div>
            ) : (
              <div className="min-w-0 w-full">
                {!profile && !isNewUser ? null : <ClientProfile />}
              </div>
            )}

            {onboarding?.isBasicInfoComplete && onboarding?.canAddPreferences ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border-default bg-bg-primary px-4 py-3">
                <p className="text-body-sm text-fg-secondary">
                  Optional: add care preferences to speed up job posting.
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="cursor-pointer"
                  onClick={() => navigate('/client/profile/preferences')}
                >
                  Add preferences
                </Button>
              </div>
            ) : null}
          </div>
        </main>
      </div>
    </>
  );
};

export default React.memo(ClientOnboarding);
