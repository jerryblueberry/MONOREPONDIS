import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import { Button } from '../../../components/ui/button/button';
import { fetchWorkerComplianceSummary } from '../../../api/adminOps';

const QUEUE_LINKS = [
  { label: 'Pending', status: 'Pending', metricKey: 'pendingDocuments' },
  { label: 'Expiring soon', status: 'Expiring Soon', metricKey: 'expiringWithin30Days' },
  { label: 'Expired', status: 'Expired', metricKey: 'expiredCredentials' },
];

const OPS_STALE_MS = 60_000;

const WorkerComplianceCentre = () => {
  const navigate = useNavigate();

  useEffect(() => {
    document.title = 'Worker compliance | Admin';
  }, []);

  const summaryQuery = useQuery({
    queryKey: ['admin-compliance-summary'],
    queryFn: fetchWorkerComplianceSummary,
    staleTime: OPS_STALE_MS,
  });

  const summary = summaryQuery.data?.data || {};

  const metrics = [
    { label: 'Total workers', value: summary.totalWorkers },
    { label: 'Fully verified', value: summary.fullyVerified },
    { label: 'Pending documents', value: summary.pendingDocuments },
    { label: 'Expiring soon', value: summary.expiringWithin30Days },
    { label: 'Expired', value: summary.expiredCredentials },
    { label: 'Incomplete onboarding', value: summary.incompleteOnboarding },
  ];

  return (
    <AdminPage>
      <AdminBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
          { label: 'Worker compliance' },
        ]}
      />
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-display-xs font-semibold text-fg-primary">Worker Compliance Centre</h1>
          <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
            Pool-wide credential health. Open the document verification queue to review individual
            credentials; approve or reject on the worker profile.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            size="md"
            loading={summaryQuery.isFetching}
            onClick={() => summaryQuery.refetch()}
          >
            Refresh
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => navigate('/admin/compliance/document-expiry')}
          >
            Document expiry
          </Button>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => navigate('/admin/compliance/documents?status=Pending')}
          >
            Open document queue
          </Button>
        </div>
      </header>

      {summaryQuery.isError ? (
        <p className="mb-4 text-body-sm text-fg-error" role="alert">
          Could not load compliance summary.
        </p>
      ) : null}

      <ul className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map((m) => (
          <li
            key={m.label}
            className="rounded-sm border border-border-default bg-bg-primary px-4 py-4"
          >
            <p className="text-body-sm text-fg-secondary">{m.label}</p>
            <p className="mt-1 text-display-xs font-semibold tabular-nums text-fg-primary">
              {summaryQuery.isLoading ? '—' : String(m.value ?? 0)}
            </p>
          </li>
        ))}
      </ul>

      <section className="rounded-sm border border-border-default bg-bg-primary px-4 py-5 sm:px-5">
        <h2 className="text-body-md font-semibold text-fg-primary">Credential queues</h2>
        <p className="mt-1 text-body-sm text-fg-secondary">
          Canonical review lives on Document verification — one queue for typed and other certs.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {QUEUE_LINKS.map((link) => (
            <Button
              key={link.status}
              type="button"
              size="md"
              variant="secondary"
              onClick={() =>
                navigate(`/admin/compliance/documents?status=${encodeURIComponent(link.status)}`)
              }
            >
              {link.label}
              {!summaryQuery.isLoading ? ` (${summary[link.metricKey] ?? 0})` : ''}
            </Button>
          ))}
        </div>
      </section>
    </AdminPage>
  );
};

export default WorkerComplianceCentre;
