import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  ChevronDown,
  ClipboardList,
  Clock,
  FileText,
  RefreshCw,
  Users
} from 'lucide-react';
import AdminPage from '../../../components/admin/AdminPage';
import { RecordCard, selectClass } from '../../../components/admin/RecordCard';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import {
  ADMIN_DASHBOARD_STALE_MS,
  fetchAdminDashboardDetails,
  fetchAdminDashboardKpis,
} from '../../../api/adminDashboard';

const DIRECTORY_LINKS = [
  { label: 'Workers', icon: Briefcase, path: '/admin/workers', hint: 'Worker directory' },
  { label: 'Users', icon: Users, path: '/admin/users', hint: 'Account directory' },
  { label: 'References', icon: ClipboardList, path: '/admin/all-references', hint: 'Reference checks' },
  { label: 'Clients', icon: Building2, path: '/admin/clients', hint: 'Client profiles' },
];

const OPS_LINKS = [
  {
    label: 'Awaiting verify',
    icon: BadgeCheck,
    path: '/admin/clients?status=submitted',
    hint: 'Clients submitted for review',
    countKey: 'submittedClients',
  },
  {
    label: 'Care logs',
    icon: FileText,
    path: '/admin/care-record-logs',
    hint: 'Care-record audit trail',
  },
];

const PERIODS = [
  ['7d', 'Last 7 days'],
  ['30d', 'Last 30 days'],
  ['90d', 'Last 90 days'],
  ['1y', 'Last year']
];

const formatWhen = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'd MMM yyyy');
};

const labelOf = (value) => String(value || 'Unknown').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');

const trendText = (value) => {
  if (value == null) return null;
  if (value === 0) return 'No change this period';
  return `${value > 0 ? '+' : ''}${value}% this period`;
};

const AdminDashboard = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const period = PERIODS.some(([value]) => value === params.get('period')) ? params.get('period') : '30d';

  const kpis = useQuery({
    queryKey: ['admin-dashboard-kpis', period],
    queryFn: () => fetchAdminDashboardKpis(period),
    staleTime: ADMIN_DASHBOARD_STALE_MS,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    placeholderData: keepPreviousData,
  });

  const details = useQuery({
    queryKey: ['admin-dashboard-details', period],
    queryFn: () => fetchAdminDashboardDetails(period),
    staleTime: ADMIN_DASHBOARD_STALE_MS,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    document.title = 'Dashboard | Admin';
  }, []);

  const setPeriod = (value) => {
    const next = new URLSearchParams(params);
    if (!value || value === '30d') next.delete('period');
    else next.set('period', value);
    setParams(next);
  };

  const refresh = async () => {
    await Promise.all([
      queryClient.refetchQueries({ queryKey: ['admin-dashboard-kpis', period] }),
      queryClient.refetchQueries({ queryKey: ['admin-dashboard-details', period] }),
    ]);
  };

  const isRefreshing = kpis.isFetching || details.isFetching;
  const metrics = kpis.data || {};

  return (
    <AdminPage>
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-display-xs font-semibold text-fg-primary">Dashboard</h1>
            <p className="mt-2 max-w-2xl text-body-sm text-fg-secondary">
              Platform overview and key metrics.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative block min-w-40">
              <span className="sr-only">Period</span>
              <select
                className={`${selectClass} h-10 cursor-pointer`}
                value={period}
                onChange={(event) => setPeriod(event.target.value)}
              >
                {PERIODS.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
            </label>
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="h-10 cursor-pointer"
              leadingIcon={<RefreshCw className={isRefreshing ? 'animate-spin' : undefined} aria-hidden="true" />}
              onClick={refresh}
              disabled={isRefreshing}
              aria-label="Refresh dashboard"
            >
              Refresh
            </Button>
          </div>
        </div>

        <nav
          aria-label="Quick navigation"
          className="flex w-full items-center overflow-x-auto rounded-sm border border-border-default bg-bg-elevated p-1"
        >
          <div className="flex min-w-0 flex-1 items-center gap-0.5">
            {DIRECTORY_LINKS.map((item) => (
              <QuickNavButton
                key={item.path}
                item={item}
                onNavigate={navigate}
              />
            ))}
          </div>
          <div className="mx-1 h-6 w-px shrink-0 bg-border-default" aria-hidden="true" />
          <div className="flex shrink-0 items-center gap-0.5">
            {OPS_LINKS.map((item) => (
              <QuickNavButton
                key={item.path}
                item={item}
                count={item.countKey != null ? metrics[item.countKey] : undefined}
                loading={item.countKey != null && kpis.isLoading}
                onNavigate={navigate}
              />
            ))}
          </div>
        </nav>
      </header>

      {kpis.isError ? (
        <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
          <p className="font-medium">Dashboard numbers could not be loaded</p>
          <p className="mt-1 text-body-sm">{kpis.error?.response?.data?.message || 'Try again.'}</p>
          <button
            type="button"
            onClick={() => kpis.refetch()}
            className="mt-3 h-10 cursor-pointer rounded-sm bg-bg-error-solid px-3 text-body-sm font-medium text-fg-on-error focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
          >
            Try again
          </button>
        </div>
      ) : (
        <section aria-label="Key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Users" value={metrics.totalUsers} hint={trendText(metrics.trending?.users)} icon={Users} loading={kpis.isLoading} />
          <MetricCard label="Active workers" value={metrics.activeWorkers} hint={trendText(metrics.trending?.workers)} icon={Briefcase} loading={kpis.isLoading} />
          <MetricCard label="Clients" value={metrics.totalClients} hint={metrics.deletedClients != null && !kpis.isLoading ? `${metrics.deletedClients} deleted` : 'Active profiles'} icon={Building2} loading={kpis.isLoading} />
          <MetricCard label="Active clients" value={metrics.activeClients} hint="Verified in 30 days" icon={BadgeCheck} loading={kpis.isLoading} />
          <MetricCard
            label="Awaiting verification"
            value={metrics.submittedClients}
            hint="Clients submitted for review"
            icon={BadgeCheck}
            loading={kpis.isLoading}
            onClick={() => navigate('/admin/clients?status=submitted')}
          />
          <MetricCard label="Pending references" value={metrics.pendingReferences} hint="Waiting to start" icon={ClipboardList} loading={kpis.isLoading} />
          <MetricCard label="Pending timesheets" value={metrics.pendingTimesheets} hint="Ready to review" icon={Clock} loading={kpis.isLoading} onClick={() => navigate('/time-sheets')} />
          <MetricCard label="Onboarding" value={kpis.isLoading ? null : `${metrics.completionRate || 0}%`} hint="Basic info complete (100%)" icon={BadgeCheck} loading={kpis.isLoading} />
          <MetricCard label="Reference completion" value={kpis.isLoading ? null : `${metrics.referenceCompletionRate || 0}%`} hint="Completed checks" icon={FileText} loading={kpis.isLoading} />
        </section>
      )}

      {details.isError ? (
        <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
          <p className="font-medium">The rest of the dashboard could not be loaded</p>
          <p className="mt-1 text-body-sm">{details.error?.response?.data?.message || 'Headline numbers may still be available above.'}</p>
          <button
            type="button"
            onClick={() => details.refetch()}
            className="mt-3 h-10 cursor-pointer rounded-sm bg-bg-error-solid px-3 text-body-sm font-medium text-fg-on-error focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
          >
            Try again
          </button>
        </div>
      ) : null}

      <section aria-label="Dashboard details" className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <RecordCard title="Accounts">
          <CountList loading={details.isLoading && !details.data} rows={details.data?.usersByRole} empty="No accounts yet." />
        </RecordCard>
        <RecordCard title="Worker verification">
          <CountList loading={details.isLoading && !details.data} rows={details.data?.workersByVerification} empty="No worker profiles yet." />
        </RecordCard>
        <RecordCard title="Client status">
          <CountList loading={details.isLoading && !details.data} rows={details.data?.clientsByStatus} empty="No client profiles yet." />
        </RecordCard>
        <RecordCard title="References">
          <CountList loading={details.isLoading && !details.data} rows={details.data?.referencesByStatus} empty="No references yet." />
        </RecordCard>
        <RecordCard title="Timesheets">
          <CountList loading={details.isLoading && !details.data} rows={details.data?.timesheetsByStatus} empty="No timesheets yet." />
        </RecordCard>
        <RecordCard title="Skills">
          {details.isLoading && !details.data ? <CardSkeleton /> : (
            details.data?.topSkills?.length ? (
              <ul className="flex flex-wrap gap-2">
                {details.data.topSkills.map((skill) => (
                  <li key={skill.name}>
                    <Badge variant="brand" size="lg">
                      {skill.name} <span className="tabular-nums">{skill.count}</span>
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : <p className="text-body-sm text-fg-secondary">No skills listed.</p>
          )}
        </RecordCard>
        <RecordCard title="Today">
          {details.isLoading && !details.data ? <CardSkeleton /> : (
            <dl className="grid gap-3 text-body-sm">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-fg-secondary">People active</dt>
                <dd className="tabular-nums text-fg-primary">{details.data?.activeToday || 0}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-fg-secondary">Documents on file</dt>
                <dd className="tabular-nums text-fg-primary">{details.data?.documents || 0}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-fg-secondary">Unread notifications</dt>
                <dd className="tabular-nums text-fg-primary">{details.data?.notifications?.unread || 0}</dd>
              </div>
            </dl>
          )}
        </RecordCard>
        <RecordCard title="Recent activity">
          {details.isLoading && !details.data ? <CardSkeleton /> : (
            details.data?.recentActivity?.length ? (
              <ul className="grid gap-3">
                {details.data.recentActivity.map((item) => (
                  <li key={item.id} className="flex items-baseline justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-body-md text-fg-primary">{item.description}</p>
                      <p className="text-body-sm text-fg-secondary">
                        {[labelOf(item.type), item.actor].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <time className="shrink-0 text-body-sm tabular-nums text-fg-tertiary" dateTime={item.createdAt}>
                      {formatWhen(item.createdAt)}
                    </time>
                  </li>
                ))}
              </ul>
            ) : <p className="text-body-sm text-fg-secondary">No recent activity.</p>
          )}
        </RecordCard>
      </section>
    </AdminPage>
  );
};

const QuickNavButton = ({ item, count, loading, onNavigate }) => {
  const Icon = item.icon;
  const showCount = count != null || loading;

  return (
    <button
      type="button"
      title={item.hint}
      onClick={() => onNavigate(item.path)}
      className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-sm px-3 text-body-sm font-medium text-fg-secondary transition-colors hover:bg-bg-secondary hover:text-fg-primary focus-visible:bg-bg-secondary focus-visible:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
    >
      <Icon className="h-4 w-4 shrink-0 text-fg-tertiary" aria-hidden="true" />
      <span>{item.label}</span>
      {showCount ? (
        loading ? (
          <span className="h-5 w-6 animate-pulse rounded-sm bg-bg-tertiary" aria-hidden="true" />
        ) : (
          <Badge variant={count > 0 ? 'warning' : 'gray'} size="lg" className="tabular-nums">
            {count ?? 0}
          </Badge>
        )
      ) : null}
    </button>
  );
};

const MetricCard = ({ label, value, hint, icon: Icon, loading, onClick }) => {
  const className =
    'rounded-sm border border-border-default bg-bg-elevated p-5 text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]';
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-body-sm text-fg-secondary">{label}</h2>
        <Icon className="h-4 w-4 text-fg-tertiary" aria-hidden="true" />
      </div>
      {loading ? (
        <div className="mt-3 h-8 w-16 animate-pulse rounded-sm bg-bg-tertiary" />
      ) : (
        <p className="mt-3 text-display-xs font-semibold tabular-nums text-fg-primary">{value ?? 0}</p>
      )}
      <p className="mt-1 text-body-sm text-fg-tertiary">{hint}</p>
    </>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${className} cursor-pointer hover:bg-bg-secondary`}>
        {body}
      </button>
    );
  }
  return <article className={className}>{body}</article>;
};

const CountList = ({ rows, loading, empty }) => {
  const entries = Object.entries(rows || {}).filter(([, count]) => count);
  if (loading) return <CardSkeleton />;
  if (!entries.length) return <p className="text-body-sm text-fg-secondary">{empty}</p>;
  return (
    <ul className="flex flex-wrap gap-2">
      {entries.map(([name, count]) => (
        <li key={name}>
          <Badge variant="gray" size="lg" className="capitalize">
            {labelOf(name)} <span className="tabular-nums">{count}</span>
          </Badge>
        </li>
      ))}
    </ul>
  );
};

const CardSkeleton = () => (
  <div className="grid gap-2">
    <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
    <div className="h-4 w-1/2 animate-pulse rounded-sm bg-bg-tertiary" />
  </div>
);

export default AdminDashboard;
