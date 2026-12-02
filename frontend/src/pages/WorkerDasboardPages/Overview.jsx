import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import WorkerNavbar from '../../components/Navbar/WorkerNavbar';
import DashboardSidebar from '../../components/workerDashboard/components/DashboardSidebar/DashboardSidebar';
import OnboardingPrompt from '../../components/workerDashboard/components/OnboardingPrompt/OnboardingPrompt';
import {
  AvailabilitySnapshotCard,
  OverviewAlerts,
  OverviewNotificationsCard,
  OverviewQuickLinks,
  OverviewSkillsCard,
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

const PANEL = 'rounded-sm border border-border-default bg-bg-elevated p-5 sm:p-6';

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
    skills,
    notifications,
    expiringNext,
    expiringWithin30Days,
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
  const pendingCerts = Number(certStats?.pending || 0);

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <DashboardSidebar reserveSpace={false} />
        <main
          ref={mainContentRef}
          className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-y-auto transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--worker-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--worker-sidebar-width,280px))]"
        >
          {isLoading ? (
            <div className="flex flex-1 items-center justify-center px-4 py-16">
              <LoadingSpinner
                size="lg"
                showLogo
                logoSize="md"
                text="Loading overview…"
              />
            </div>
          ) : (
            <div className="flex w-full flex-col gap-6 px-4 py-6 sm:gap-8 sm:px-6 sm:py-8 lg:px-8">
              {needsOnboarding ? (
                <OnboardingPrompt {...onboardingPromptProps} />
              ) : hasError && !overviewData ? (
                <div className="rounded-sm border border-border-error bg-bg-elevated px-4 py-8 text-center sm:px-6">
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
                  <header className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div className="min-w-0 max-w-2xl">
                      <h1 className="text-display-xs font-semibold text-fg-primary text-balance">
                        {getGreeting()}, {user?.firstName || 'there'}
                      </h1>
                      <p className="mt-2 text-body-sm text-fg-secondary">
                        Certifications, timesheets, and activity in one place.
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
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Badge size="lg" variant={certBadgeVariant} fill="subtle">
                        {(certStats?.verified || 0)}/{(certStats?.total || 0)} certs verified
                      </Badge>
                      {(certStats?.expiring || 0) > 0 || expiringWithin30Days > 0 ? (
                        <Badge size="lg" variant="warning" fill="subtle">
                          {certStats?.expiring || expiringWithin30Days} expiring
                        </Badge>
                      ) : null}
                    </div>
                  </header>

                  {hasError ? (
                    <p className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-3 text-body-sm text-fg-error">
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

                  <OverviewQuickLinks
                    unreadMessages={Number(notifications?.unreadCount || 0)}
                    pendingCerts={pendingCerts}
                  />

                  <section
                    aria-label="Key metrics"
                    className={`${PANEL} min-w-0`}
                  >
                    <div className="-mx-1 overflow-x-auto overscroll-x-contain px-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:overflow-visible sm:px-0">
                      <div className="flex w-max gap-6 sm:grid sm:w-full sm:grid-cols-3 sm:gap-x-8 sm:gap-y-6 xl:grid-cols-6 xl:gap-x-8">
                        <div className="w-36 shrink-0 sm:w-auto sm:min-w-0">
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
                        </div>
                        <div className="w-36 shrink-0 sm:w-auto sm:min-w-0">
                          <StatCard
                            title="Hourly rate"
                            value={
                              <>
                                {hourlyRate || 0}
                                <span className="ml-1 text-body-sm font-normal text-fg-secondary">/hr</span>
                              </>
                            }
                            subtitle={
                              availability?.weeklyHours > 0
                                ? `${availability.weeklyHours} hrs/wk available`
                                : availability?.suburb || 'Set availability'
                            }
                          />
                        </div>
                        <div className="w-36 shrink-0 sm:w-auto sm:min-w-0">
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
                        </div>
                        <div className="w-36 shrink-0 sm:w-auto sm:min-w-0">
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
                        </div>
                        <div className="w-36 shrink-0 sm:w-auto sm:min-w-0">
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
                        </div>
                        <div className="w-36 shrink-0 sm:w-auto sm:min-w-0">
                          <StatCard
                            title="Hours (30d)"
                            value={
                              <>
                                {last30.hours || 0}
                                <span className="ml-1 text-body-sm font-normal text-fg-secondary">hrs</span>
                              </>
                            }
                            subtitle={`This week ${last7.hours || 0} hrs · ${money(last30.pay)}`}
                            navigateTo="/worker/timesheets"
                          />
                        </div>
                      </div>
                    </div>
                  </section>

                  <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(300px,0.85fr)] lg:gap-6 xl:gap-8">
                    <div className="flex min-w-0 flex-col gap-5">
                      <div className={PANEL}>
                        <RecentTimesheetsCard
                          recent={recentTimesheets}
                          active={activeTimesheet}
                          period={timesheetPeriod}
                        />
                      </div>
                      <div className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2 md:items-stretch">
                        <div className={`${PANEL} h-full`}>
                          <AvailabilitySnapshotCard availability={availability} />
                        </div>
                        <div className={`${PANEL} h-full`}>
                          <RecentReferencesCard
                            recentReferences={recentReferences}
                            stats={referenceStats}
                          />
                        </div>
                      </div>
                    </div>

                    <aside className="flex min-w-0 flex-col gap-5">
                      {profileCompleteness < 100 ? (
                        <div className={PANEL}>
                          <ProfileCompletenessCard
                            percentage={profileCompleteness}
                            completedSections={completedSections}
                            onContinue={handleContinueOnboarding}
                          />
                        </div>
                      ) : null}
                      <div className={PANEL}>
                        <VerificationStatusCard
                          verificationDetail={verificationDetail}
                          certStats={certStats}
                          expiringNext={expiringNext}
                          expiringWithin30Days={expiringWithin30Days}
                        />
                      </div>
                      <div className={PANEL}>
                        <OverviewNotificationsCard notifications={notifications} />
                      </div>
                      <div className={PANEL}>
                        <OverviewSkillsCard skills={skills} />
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
