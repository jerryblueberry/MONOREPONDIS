import { format } from 'date-fns';
import {
  Briefcase,
  LogIn,
  MessageSquare,
  Users,
} from 'lucide-react';
import ClientAnalyticsShell from '../../../components/ClientComponents/ClientAnalytics/ClientAnalyticsShell';
import {
  SettingsCard,
  StatusBanner,
} from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives';
import { Button } from '../../../components/ui/button/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { useEngagementMetrics } from '../../../stores/useClientProfileStore';
import { cn } from '../../../lib/cn';

const formatWhen = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'd MMM yyyy · HH:mm');
};

const formatCount = (value) => {
  if (value == null || Number.isNaN(Number(value))) return '0';
  return new Intl.NumberFormat('en-AU').format(Number(value));
};

const MetricTile = ({ label, value, hint, Icon }) => (
  <div className="flex min-w-0 flex-col gap-3 rounded-md border border-border-default bg-bg-primary p-4 sm:p-5">
    <div className="flex items-start justify-between gap-3">
      <p className="text-body-sm font-medium text-fg-secondary">{label}</p>
      {Icon ? (
        <span
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-bg-secondary text-fg-secondary"
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </span>
      ) : null}
    </div>
    <p className="text-display-xs font-semibold tabular-nums text-fg-primary">{value}</p>
    {hint ? <p className="text-body-sm text-fg-tertiary">{hint}</p> : null}
  </div>
);

const DetailRow = ({ label, value, className }) => (
  <div
    className={cn(
      'flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6',
      className,
    )}
  >
    <p className="shrink-0 text-body-sm font-medium text-fg-secondary">{label}</p>
    <p className="min-w-0 text-body-md tabular-nums text-fg-primary sm:text-right">{value}</p>
  </div>
);

const EngagementSkeleton = () => (
  <div className="flex flex-col gap-5" role="status" aria-busy="true" aria-live="polite">
    <span className="sr-only">Loading engagement metrics</span>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <div
          key={index}
          className="rounded-md border border-border-default bg-bg-primary p-4 sm:p-5"
        >
          <Skeleton className="h-4 w-24" />
          <Skeleton className="mt-4 h-8 w-16" />
          <Skeleton className="mt-3 h-4 w-32" />
        </div>
      ))}
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      {Array.from({ length: 2 }).map((_, index) => (
        <section
          key={index}
          className="rounded-md border border-border-default bg-bg-primary"
          aria-hidden="true"
        >
          <div className="border-b border-border-default px-4 py-4 sm:px-5">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="mt-2 h-4 w-48 max-w-full" />
          </div>
          <div className="divide-y divide-border-default px-4 sm:px-5">
            {Array.from({ length: 3 }).map((__, row) => (
              <div key={row} className="flex justify-between gap-4 py-3">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-5 w-20" />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  </div>
);

export default function ClientEngagement() {
  const { data, isLoading, isError, error, refetch } = useEngagementMetrics();

  const highlightMetrics = [
    {
      label: 'Total logins',
      value: formatCount(data?.totalLogins),
      hint: `Last login ${formatWhen(data?.lastLogin)}`,
      Icon: LogIn,
    },
    {
      label: 'Jobs active',
      value: formatCount(data?.jobsActive),
      hint: `${formatCount(data?.jobsPosted)} posted overall`,
      Icon: Briefcase,
    },
    {
      label: 'Workers contacted',
      value: formatCount(data?.workersContacted),
      hint: `Last contact ${formatWhen(data?.lastWorkerContactedAt)}`,
      Icon: Users,
    },
    {
      label: 'Messages exchanged',
      value: formatCount(data?.messagesExchanged),
      hint: 'Across workforce conversations',
      Icon: MessageSquare,
    },
  ];

  return (
    <ClientAnalyticsShell
      title="Engagement"
      description="Snapshot of portal activity for your account. Counters update as jobs and messages are used."
    >
      {isLoading ? <EngagementSkeleton /> : null}

      {isError ? (
        <StatusBanner variant="error" title="Could not load engagement metrics">
          <p className="text-body-sm text-fg-secondary">
            {error?.message || 'Try again later.'}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="mt-3 cursor-pointer"
            onClick={() => refetch()}
          >
            Retry
          </Button>
        </StatusBanner>
      ) : null}

      {!isLoading && !isError ? (
        <div className="flex flex-col gap-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {highlightMetrics.map((metric) => (
              <MetricTile key={metric.label} {...metric} />
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <SettingsCard
              title="Activity"
              description="Sign-in and profile visibility signals."
            >
              <div className="divide-y divide-border-default">
                <DetailRow label="Total logins" value={formatCount(data?.totalLogins)} />
                <DetailRow label="Last login" value={formatWhen(data?.lastLogin)} />
                <DetailRow
                  label="Profile views"
                  value={formatCount(data?.profileViewCount)}
                />
                <DetailRow
                  label="Avg response time"
                  value={
                    data?.averageResponseTime != null
                      ? `${formatCount(data.averageResponseTime)} min`
                      : '—'
                  }
                />
              </div>
            </SettingsCard>

            <SettingsCard
              title="Workforce"
              description="Job posting and worker outreach activity."
            >
              <div className="divide-y divide-border-default">
                <DetailRow label="Jobs posted" value={formatCount(data?.jobsPosted)} />
                <DetailRow label="Jobs active" value={formatCount(data?.jobsActive)} />
                <DetailRow
                  label="Workers contacted"
                  value={formatCount(data?.workersContacted)}
                />
                <DetailRow
                  label="Messages exchanged"
                  value={formatCount(data?.messagesExchanged)}
                />
                <DetailRow
                  label="Last job posted"
                  value={formatWhen(data?.lastJobPostedAt)}
                />
                <DetailRow
                  label="Last worker contact"
                  value={formatWhen(data?.lastWorkerContactedAt)}
                />
              </div>
            </SettingsCard>
          </div>
        </div>
      ) : null}
    </ClientAnalyticsShell>
  );
}
