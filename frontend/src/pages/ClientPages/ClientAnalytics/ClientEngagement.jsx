import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { Loader2 } from 'lucide-react';
import ClientPage from '../../../components/ClientComponents/ClientPage';
import ClientBreadcrumb from '../../../components/ClientComponents/ClientBreadcrumb';
import { RecordCard, RecordRows } from '../../../components/admin/RecordCard';
import { Button } from '../../../components/ui/button/button';
import { useEngagementMetrics } from '../../../stores/useClientProfileStore';

const formatWhen = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'd MMM yyyy · HH:mm');
};

export default function ClientEngagement() {
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch } = useEngagementMetrics();

  useEffect(() => {
    document.title = 'Engagement metrics | Client';
  }, []);

  return (
    <ClientPage>
      <ClientBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/client-dashboard') },
          { label: 'Analytics' },
          { label: 'Engagement' },
        ]}
      />
      <header>
        <h1 className="text-display-xs font-semibold text-fg-primary">Engagement metrics</h1>
        <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
          Snapshot of portal activity for your organisation account. Counters grow as jobs and
          messages are used.
        </p>
      </header>

      {isLoading ? (
        <p className="inline-flex items-center gap-2 text-body-sm text-fg-secondary">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Loading metrics…
        </p>
      ) : isError ? (
        <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
          <p className="font-medium">Could not load engagement metrics</p>
          <p className="mt-1 text-body-sm">{error?.message || 'Try again'}</p>
          <Button type="button" variant="primary" size="md" className="mt-3 cursor-pointer" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <RecordCard title="Activity">
            <RecordRows
              rows={[
                ['Total logins', String(data?.totalLogins ?? 0)],
                ['Last login', formatWhen(data?.lastLogin)],
                ['Profile views', String(data?.profileViewCount ?? 0)],
                [
                  'Avg response (min)',
                  data?.averageResponseTime != null ? String(data.averageResponseTime) : '—',
                ],
              ]}
            />
          </RecordCard>
          <RecordCard title="Workforce">
            <RecordRows
              rows={[
                ['Jobs posted', String(data?.jobsPosted ?? 0)],
                ['Jobs active', String(data?.jobsActive ?? 0)],
                ['Workers contacted', String(data?.workersContacted ?? 0)],
                ['Messages exchanged', String(data?.messagesExchanged ?? 0)],
                ['Last job posted', formatWhen(data?.lastJobPostedAt)],
                ['Last worker contact', formatWhen(data?.lastWorkerContactedAt)],
              ]}
            />
          </RecordCard>
        </div>
      )}
    </ClientPage>
  );
}
