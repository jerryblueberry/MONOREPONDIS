import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import WorkerNavbar from '../../components/Navbar/WorkerNavbar';
import DashboardSidebar from '../../components/workerDashboard/components/DashboardSidebar/DashboardSidebar';
import OnboardingPrompt from '../../components/workerDashboard/components/OnboardingPrompt/OnboardingPrompt';
import {
  AvailabilitySnapshotCard,
  OverviewAlerts,
  ProfileCompletenessCard,
  RecentReferencesCard,
  RecentTimesheetsCard,
  StatCard,
  VerificationStatusCard,
  getCertColor,
} from '../../components/workerDashboard/components/OverviewComponents';
import { Badge } from '../../components/ui/badge/badge';
import { useOverview } from '../../hooks/useOverview';
import { getGreeting } from '../../components/OverviewComponents/utils/dateHelpers';

const formatExperience = (months = 0) => {
  if (!months) return null;
  const years = Math.floor(months / 12);
  const rem = months % 12;
  if (years > 0 && rem > 0) return `${years}y ${rem}m`;
  if (years > 0) return `${years} yr${years === 1 ? '' : 's'}`;
  return `${rem} mo`;
};

const money = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '$0';
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    maximumFractionDigits: 0,
  }).format(amount);
};

const Overview = () => {
  const navigate = useNavigate();
  const mainContentRef = useRef(null);

  const {
    user,
    overviewData,
    profileStatus,
    verificationDetail,
    profileCompleteness,
    completedSections,
    needsOnboarding,
    nextOnboardingStep,
    certStats,
    referenceStats,
    recentReferences,
    timesheetStats,
    recentTimesheets,
    activeTimesheet,
    timesheetPeriod,
    hourlyRate,
    workHistory,
    workHistoryCount,
    availability,
    ratings,
    alerts,
    isLoading,
    hasError,
    refetch,
  } = useOverview();

  useEffect(() => {
    if (mainContentRef.current) {
      mainContentRef.current.scrollTop = 0;
    }
  }, []);

  const handleContinueOnboarding = useCallback(() => {
    navigate('/onboarding');
  }, [navigate]);

  const onboardingPromptProps = useMemo(
    () => ({
      percentage: profileStatus?.profileCompleteness?.percentage || profileCompleteness || 0,
      nextStep: nextOnboardingStep,
      onContinue: handleContinueOnboarding,
      completedSections:
        profileStatus?.profileCompleteness?.completedSections || completedSections || {},
    }),
    [
      profileStatus?.profileCompleteness?.percentage,
      profileStatus?.profileCompleteness?.completedSections,
      profileCompleteness,
      completedSections,
      nextOnboardingStep,
      handleContinueOnboarding,
    ],
  );

  const certTone = getCertColor(certStats || {});
  const certBadgeVariant =
    certTone === 'error' ? 'error' : certTone === 'warning' ? 'warning' : 'brand';

  const timesheetTotal =
    (timesheetStats?.approved || 0) +
    (timesheetStats?.submitted || 0) +
    (timesheetStats?.pending_review || 0) +
    (timesheetStats?.draft || 0);

  const experienceLabel = formatExperience(workHistory?.totalExperienceMonths);
  const last7 = timesheetPeriod?.last7Days || { hours: 0, pay: 0 };
  const last30 = timesheetPeriod?.last30Days || { hours: 0, pay: 0 };

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <DashboardSidebar reserveSpace={false} />
        <main
          ref={mainContentRef}
          className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-y-auto px-4 pb-10 pt-6 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--worker-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--worker-sidebar-width,280px))]"
        >
          {isLoading ? (
            <div className="flex flex-1 items-center justify-center py-16">
              <LoadingSpinner
                size="lg"
                showLogo
                logoSize="md"
                text="Loading overview…"
              />
            </div>
          ) : (
            <div className="flex w-full flex-col gap-8">
              {needsOnboarding ? (
                <OnboardingPrompt {...onboardingPromptProps} />
              ) : hasError && !overviewData ? (
                <div className="border-y border-border-error py-6 text-center">
                  <p className="text-body-md font-medium text-fg-primary">Could not load overview</p>
                  <p className="mt-1 text-body-sm text-fg-secondary">
                    Check your connection and try again.
                  </p>
                  <button
                    type="button"
                    className="mt-4 cursor-pointer text-body-sm font-medium text-fg-brand underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                    onClick={() => refetch?.()}
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <>
                  <header className="min-w-0 max-w-2xl">
                    <h1 className="text-display-xs font-semibold text-fg-primary">
                      {getGreeting()}, {user?.firstName || 'there'}
                    </h1>
                    <p className="mt-2 text-body-sm text-fg-secondary">
                      Your certifications, timesheets, and activity in one place.
                      {ratings?.count > 0 ? (
                        <>
                          {' '}
                          Rated{' '}
                          <span className="tabular-nums text-fg-primary">
                            {Number(ratings.average || 0).toFixed(1)}
                          </span>
                          <span className="text-fg-tertiary">
                            {' '}
                            ({ratings.count} review{ratings.count === 1 ? '' : 's'})
                          </span>
                          .
                        </>
                      ) : null}
                    </p>
                  </header>

                  {hasError ? (
                    <p className="border-y border-border-error py-3 text-body-sm text-fg-error">
                      Some overview data could not be refreshed.{' '}
                      <button
                        type="button"
                        className="cursor-pointer font-medium underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                        onClick={() => refetch?.()}
                      >
                        Try again
                      </button>
                    </p>
                  ) : null}

                  <OverviewAlerts alerts={alerts} />

                  <section
                    aria-label="Key metrics"
                    className="border-y border-border-default py-6"
                  >
                    <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 xl:grid-cols-6">
                      <StatCard
                        title="Certifications"
                        value={certStats?.total || 0}
                        navigateTo="/my-certifications"
                        badges={[
                          ...((certStats?.verified || 0) > 0
                            ? [{ label: `${certStats.verified} verified` }]
                            : []),
                          ...((certStats?.pending || 0) > 0
                            ? [{ label: `${certStats.pending} pending` }]
                            : []),
                          ...(((certStats?.rejected || 0) + (certStats?.expired || 0)) > 0
                            ? [{
                                label: `${(certStats.rejected || 0) + (certStats.expired || 0)} issues`,
                              }]
                            : []),
                        ].slice(0, 2)}
                      />
                      <StatCard
                        title="Hourly rate"
                        value={
                          <>
                            {hourlyRate || 0}
                            <span className="ml-1 text-body-sm font-normal text-fg-secondary">/hr</span>
                          </>
                        }
                      />
                      <StatCard
                        title="Timesheets"
                        value={timesheetTotal}
                        navigateTo="/worker/timesheets"
                        badges={[
                          ...((timesheetStats?.approved || 0) > 0
                            ? [{ label: `${timesheetStats.approved} approved` }]
                            : []),
                          ...((timesheetStats?.draft || 0) > 0
                            ? [{ label: `${timesheetStats.draft} draft` }]
                            : []),
                        ].slice(0, 2)}
                      />
                      <StatCard
                        title="Work history"
                        value={workHistoryCount || 0}
                        subtitle={
                          experienceLabel
                            ? `${experienceLabel} experience`
                            : workHistory?.currentRole?.title || 'Experiences'
                        }
                        navigateTo="/work-history"
                      />
                      <StatCard
                        title="References"
                        value={referenceStats?.total || 0}
                        navigateTo="/work-history"
                        badges={[
                          ...((referenceStats?.completed || 0) > 0
                            ? [{ label: `${referenceStats.completed} done` }]
                            : []),
                          ...(((referenceStats?.pending || 0) + (referenceStats?.inProgress || 0)) > 0
                            ? [{
                                label: `${(referenceStats.pending || 0) + (referenceStats.inProgress || 0)} open`,
                              }]
                            : []),
                        ].slice(0, 2)}
                      />
                      <StatCard
                        title="Hours (30d)"
                        value={
                          <>
                            {last30.hours || 0}
                            <span className="ml-1 text-body-sm font-normal text-fg-secondary">hrs</span>
                          </>
                        }
                        subtitle={`${money(last30.pay)} earned`}
                        navigateTo="/worker/timesheets"
                      />
                    </div>
                  </section>

                  <section aria-label="Weekly snapshot" className="border-b border-border-default pb-6">
                    <dl className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-3">
                      <div className="min-w-0">
                        <dt className="text-body-sm text-fg-secondary">This week</dt>
                        <dd className="mt-1 text-body-md font-semibold tabular-nums text-fg-primary">
                          {last7.hours || 0}
                          <span className="ml-1 text-body-sm font-normal text-fg-secondary">hrs</span>
                        </dd>
                        <dd className="mt-1 text-body-sm tabular-nums text-fg-tertiary">
                          {money(last7.pay)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-body-sm text-fg-secondary">Certification health</dt>
                        <dd className="mt-1">
                          <Badge size="lg" variant={certBadgeVariant} fill="subtle">
                            {(certStats?.verified || 0)}/{(certStats?.total || 0)} verified
                          </Badge>
                        </dd>
                        <dd className="mt-1 text-body-sm text-fg-tertiary">
                          {(certStats?.expiring || 0) > 0
                            ? `${certStats.expiring} expiring soon`
                            : 'No urgent expiry flags'}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-body-sm text-fg-secondary">Availability</dt>
                        <dd className="mt-1 text-body-md font-semibold tabular-nums text-fg-primary">
                          {availability?.weeklyHours > 0
                            ? `${availability.weeklyHours} hrs/wk`
                            : '—'}
                        </dd>
                        <dd
                          className="mt-1 max-w-[16rem] truncate text-body-sm text-fg-tertiary"
                          title={availability?.suburb || availability?.location || undefined}
                        >
                          {availability?.suburb || availability?.location || 'Set your suburb'}
                        </dd>
                      </div>
                    </dl>
                  </section>

                  <div className="grid grid-cols-1 gap-8 border-t border-border-default pt-8 xl:grid-cols-[minmax(0,1.65fr)_minmax(280px,1fr)] xl:gap-12">
                    <div className="flex min-w-0 flex-col gap-8">
                      <RecentTimesheetsCard
                        recent={recentTimesheets}
                        active={activeTimesheet}
                        period={timesheetPeriod}
                      />
                      <div className="grid min-w-0 gap-8 border-t border-border-default pt-8 md:grid-cols-2 md:gap-10">
                        <AvailabilitySnapshotCard availability={availability} />
                        <RecentReferencesCard
                          recentReferences={recentReferences}
                          stats={referenceStats}
                        />
                      </div>
                    </div>
                    <aside className="flex min-w-0 flex-col gap-8 border-t border-border-default pt-8 xl:border-l xl:border-t-0 xl:pl-10 xl:pt-0">
                      <ProfileCompletenessCard
                        percentage={profileCompleteness}
                        completedSections={completedSections}
                        onContinue={handleContinueOnboarding}
                      />
                      <div className="border-t border-border-default pt-8">
                        <VerificationStatusCard
                          verificationDetail={verificationDetail}
                          certStats={certStats}
                        />
                      </div>
                    </aside>
                  </div>
                </>
              )}
            </div>
          )}
        </main>
      </div>
    </>
  );
};

export default Overview;
