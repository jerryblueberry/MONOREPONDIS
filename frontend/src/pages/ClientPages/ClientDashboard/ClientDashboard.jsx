import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Circle,
  Clock3,
  FileText,
  Shield,
  UserRound,
} from 'lucide-react';
import ClientSidebar from '../../../components/ClientComponents/ClientSidebar/ClientSidebar';
import WorkerNavbar from '../../../components/Navbar/WorkerNavbar';
import LoadingSpinner from '../../../components/common/LoadingSpinner';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { useAuth } from '../../../context/AuthContext';
import { getClientProfile } from '../../../api/clientProfile';

const statusConfig = {
  draft: {
    label: 'Draft',
    variant: 'gray',
    message: 'Your profile is saved as a draft. Complete basic information to submit for review.',
  },
  submitted: {
    label: 'Under verification',
    variant: 'warning',
    message: 'Your profile has been submitted and is awaiting admin verification.',
  },
  verified: {
    label: 'Verified',
    variant: 'success',
    message: 'Your profile has been verified. You can now access matching features.',
  },
  active: {
    label: 'Active',
    variant: 'success',
    message: 'Your profile is active and ready for service matching.',
  },
};

const ClientDashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const { data: profileResp, isLoading, isError } = useQuery({
    queryKey: ['clientProfile'],
    queryFn: async () => {
      const res = await getClientProfile();
      return res.data?.profile || null;
    },
    staleTime: 5 * 60 * 1000,
    refetchInterval: 60 * 1000,
  });

  const progressPercentage = useMemo(() => {
    if (profileResp?.profileCompleteness?.percentage != null) {
      return Math.min(100, Math.round(profileResp.profileCompleteness.percentage));
    }
    return 0;
  }, [profileResp]);

  const isProfileComplete = progressPercentage === 100;
  const profileStatus = profileResp?.status || 'draft';
  const isUnderVerification = profileStatus === 'submitted';
  const isVerified = profileStatus === 'verified' || profileStatus === 'active';
  const currentStatus = statusConfig[profileStatus] || statusConfig.draft;
  const basicInfoDone = Boolean(profileResp?.profileCompleteness?.completedSteps?.basicInformation);

  const quickStats = useMemo(() => {
    const engagement = profileResp?.engagementMetrics || {};
    const documents = profileResp?.documents || [];
    const totalDocuments = documents.length;
    const verifiedDocuments = documents.filter((doc) => doc.verified).length;
    const pendingDocuments = documents.filter((doc) => !doc.verified).length;
    const expiringSoon = documents.filter((doc) => {
      if (!doc.expiresAt) return false;
      const daysUntilExpiry = Math.ceil((new Date(doc.expiresAt) - new Date()) / (1000 * 60 * 60 * 24));
      return daysUntilExpiry <= 30 && daysUntilExpiry > 0;
    }).length;

    return [
      {
        icon: Clock3,
        value: engagement.jobsActive?.toString() || '0',
        label: 'Active jobs',
        detail: 'Open job postings',
      },
      {
        icon: Calendar,
        value: engagement.totalLogins?.toString() || '0',
        label: 'Total logins',
        detail: 'Signed-in sessions',
      },
      {
        icon: FileText,
        value: `${verifiedDocuments}/${totalDocuments}`,
        label: 'Documents',
        detail: pendingDocuments > 0
          ? `${pendingDocuments} pending${expiringSoon > 0 ? `, ${expiringSoon} expiring soon` : ''}`
          : expiringSoon > 0
            ? `${expiringSoon} expiring soon`
            : 'All clear',
      },
    ];
  }, [profileResp]);

  const upcomingTasks = useMemo(() => {
    const tasks = [];
    const documents = profileResp?.documents || [];
    const preferences = profileResp?.preferences || {};
    const accountType = profileResp?.accountType || 'individual';

    documents.forEach((doc) => {
      if (!doc.expiresAt) return;
      const daysUntilExpiry = Math.ceil((new Date(doc.expiresAt) - new Date()) / (1000 * 60 * 60 * 24));
      if (daysUntilExpiry <= 30 && daysUntilExpiry > 0) {
        tasks.push({
          title: `Renew ${doc.title || doc.type} document`,
          status: daysUntilExpiry <= 7 ? 'urgent' : 'pending',
          time: daysUntilExpiry === 1 ? 'Due tomorrow' : `Due in ${daysUntilExpiry} days`,
        });
      }
    });

    const unverifiedDocs = documents.filter((doc) => !doc.verified);
    if (unverifiedDocs.length > 0) {
      tasks.push({
        title: `${unverifiedDocs.length} document${unverifiedDocs.length > 1 ? 's' : ''} pending verification`,
        status: 'pending',
        time: 'Awaiting admin review',
      });
    }

    if (accountType === 'individual' && (!preferences.supportCategories || preferences.supportCategories.length === 0)) {
      tasks.push({
        title: 'Complete care preferences',
        status: 'pending',
        time: 'Optional · helps prefill job postings',
      });
    }

    if (tasks.length === 0) {
      tasks.push({
        title: 'All tasks completed',
        status: 'completed',
        time: 'Everything looks up to date',
      });
    }

    return tasks.slice(0, 5);
  }, [profileResp]);

  const pendingCount = upcomingTasks.filter((task) => task.status !== 'completed').length;

  const welcomeCopy = isProfileComplete
    ? (isVerified
      ? 'Your profile is verified and ready for service matching.'
      : 'Your profile is under admin verification.')
    : 'Finish basic information to complete onboarding.';

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <ClientSidebar reserveSpace={false} navigate={navigate} />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-y-auto px-4 pb-10 pt-6 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--client-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--client-sidebar-width,280px))]">
          {isLoading ? (
            <div className="flex flex-1 items-center justify-center py-16">
              <LoadingSpinner size="lg" showLogo logoSize="md" text="Loading dashboard…" />
            </div>
          ) : (
            <div className="flex w-full flex-col gap-8">
              {isError ? (
                <p role="alert" className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-3 text-body-sm text-fg-error">
                  Could not load your profile. Refresh and try again.
                </p>
              ) : null}

              <header className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 max-w-2xl">
                  <h1 className="text-display-xs font-semibold text-fg-primary">
                    {`Welcome back${user?.firstName ? `, ${user.firstName}` : ''}`}
                  </h1>
                  <p className="mt-2 text-body-sm text-fg-secondary">{welcomeCopy}</p>
                </div>
                <Badge variant={currentStatus.variant} fill="subtle" size="lg">
                  {currentStatus.label}
                </Badge>
              </header>

              {!isProfileComplete ? (
                <section
                  aria-labelledby="client-onboarding-heading"
                  className="rounded-sm border border-border-default bg-bg-elevated px-4 py-5 sm:px-5"
                >
                  <h2 id="client-onboarding-heading" className="text-body-md font-medium text-fg-primary">
                    Complete your profile setup
                  </h2>
                  <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
                    You are almost there. Complete basic information to finish onboarding.
                  </p>

                  <div className="mt-5">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <p className="text-body-sm text-fg-secondary">Overall progress</p>
                      <p className="text-body-sm font-medium tabular-nums text-fg-primary">
                        {progressPercentage}%
                      </p>
                    </div>
                    <div
                      className="h-2 overflow-hidden rounded-sm bg-bg-secondary"
                      role="progressbar"
                      aria-valuenow={progressPercentage}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Profile completion"
                    >
                      <div
                        className="h-full rounded-sm bg-bg-brand-solid transition-[width] duration-300"
                        style={{ width: `${progressPercentage}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-5 flex items-center gap-3 border-t border-border-default pt-5">
                    {basicInfoDone ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-fg-brand" aria-hidden="true" />
                    ) : (
                      <Circle className="h-5 w-5 shrink-0 text-fg-tertiary" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <p className="text-body-md font-medium text-fg-primary">Basic information</p>
                      <p className="text-body-sm text-fg-secondary">
                        {basicInfoDone ? 'Completed' : 'Required to continue'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5">
                    <Button
                      type="button"
                      variant="primary"
                      trailingIcon={<ArrowRight aria-hidden="true" />}
                      onClick={() => navigate('/client-onboarding')}
                    >
                      Continue setup
                    </Button>
                  </div>
                </section>
              ) : (
                <section
                  aria-labelledby="client-status-heading"
                  className="rounded-sm border border-border-default bg-bg-elevated px-4 py-5 sm:px-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 max-w-2xl">
                      <h2 id="client-status-heading" className="text-body-md font-medium text-fg-primary">
                        Profile status: {currentStatus.label}
                      </h2>
                      <p className="mt-1 text-body-sm text-fg-secondary">{currentStatus.message}</p>
                    </div>
                    <Badge variant={currentStatus.variant} fill="subtle" size="lg">
                      {currentStatus.label}
                    </Badge>
                  </div>

                  <div className="mt-5">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <p className="text-body-sm text-fg-secondary">Profile completion</p>
                      <p className="text-body-sm font-medium tabular-nums text-fg-primary">
                        {progressPercentage}%
                      </p>
                    </div>
                    <div
                      className="h-2 overflow-hidden rounded-sm bg-bg-secondary"
                      role="progressbar"
                      aria-valuenow={progressPercentage}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Profile completion"
                    >
                      <div
                        className="h-full rounded-sm bg-bg-brand-solid transition-[width] duration-300"
                        style={{ width: `${progressPercentage}%` }}
                      />
                    </div>
                  </div>

                  {isUnderVerification && !isVerified ? (
                    <p className="mt-4 rounded-sm border border-border-default bg-bg-secondary px-4 py-3 text-body-sm text-fg-secondary">
                      Admin review usually takes 1–3 business days. You will get a notification when verification is complete.
                    </p>
                  ) : null}

                  <div className="mt-5">
                    <Button
                      type="button"
                      variant={isVerified ? 'primary' : 'secondary'}
                      trailingIcon={isVerified ? <ArrowRight aria-hidden="true" /> : undefined}
                      onClick={() => navigate('/client-onboarding')}
                    >
                      {isVerified ? 'Update profile' : 'View profile'}
                    </Button>
                  </div>
                </section>
              )}

              <section aria-label="Quick stats" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {quickStats.map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <div
                      key={stat.label}
                      className="rounded-sm border border-border-default bg-bg-elevated px-4 py-4"
                    >
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-sm bg-bg-secondary text-fg-brand">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-body-md font-medium tabular-nums text-fg-primary">{stat.value}</p>
                          <p className="text-body-sm text-fg-secondary">{stat.label}</p>
                        </div>
                      </div>
                      <p className="mt-3 text-body-sm text-fg-tertiary">{stat.detail}</p>
                    </div>
                  );
                })}
              </section>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,22rem)]">
                <section
                  aria-labelledby="client-actions-heading"
                  className="rounded-sm border border-border-default bg-bg-elevated px-4 py-5 sm:px-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h2 id="client-actions-heading" className="text-body-md font-medium text-fg-primary">
                      Action items
                    </h2>
                    <Badge variant={pendingCount > 0 ? 'warning' : 'gray'} fill="subtle" size="lg">
                      {pendingCount} pending
                    </Badge>
                  </div>

                  <ul className="mt-4 divide-y divide-border-default">
                    {upcomingTasks.map((task) => (
                      <li key={`${task.title}-${task.time}`} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                        <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-bg-secondary text-fg-secondary">
                          <FileText className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-body-md font-medium text-fg-primary">{task.title}</p>
                          <p className="mt-0.5 text-body-sm text-fg-secondary">{task.time}</p>
                        </div>
                        {task.status === 'urgent' ? (
                          <Badge variant="error" fill="subtle" size="lg">Urgent</Badge>
                        ) : task.status === 'completed' ? (
                          <Badge variant="success" fill="subtle" size="lg">Done</Badge>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>

                <section
                  aria-labelledby="client-quick-heading"
                  className="rounded-sm border border-border-default bg-bg-elevated px-4 py-5 sm:px-5"
                >
                  <h2 id="client-quick-heading" className="text-body-md font-medium text-fg-primary">
                    Quick actions
                  </h2>
                  <div className="mt-4 flex flex-col gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      className="w-full justify-start"
                      leadingIcon={<UserRound aria-hidden="true" />}
                    >
                      Find support worker
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      className="w-full justify-start"
                      leadingIcon={<Calendar aria-hidden="true" />}
                    >
                      Schedule session
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      className="w-full justify-start"
                      leadingIcon={<FileText aria-hidden="true" />}
                      onClick={() => navigate('/client/documents')}
                    >
                      View documents
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      className="w-full justify-start"
                      leadingIcon={<Shield aria-hidden="true" />}
                      onClick={() => navigate('/client/profile/preferences')}
                    >
                      Update preferences
                    </Button>
                  </div>
                  <p className="mt-4 border-t border-border-default pt-4 text-body-sm text-fg-secondary">
                    Your support coordinator will contact you within 24 hours.
                  </p>
                </section>
              </div>
            </div>
          )}
        </main>
      </div>
    </>
  );
};

export default ClientDashboard;
