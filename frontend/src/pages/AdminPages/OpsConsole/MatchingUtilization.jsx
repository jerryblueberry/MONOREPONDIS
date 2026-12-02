import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import { fetchMatchingUtilization, fetchUnmatchedClients } from '../../../api/adminOps';
import { getClientDisplayName } from '../../../utils/clientDisplayName';
import { opsQueryDefaults } from '../../../hooks/useOpsQueryDefaults';

const MatchingUtilization = () => {
  const navigate = useNavigate();

  useEffect(() => {
    document.title = 'Utilization & unmatched | Admin';
  }, []);

  const utilQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-matching-utilization'],
    queryFn: fetchMatchingUtilization,
  });

  const unmatchedQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-unmatched-clients'],
    queryFn: () => fetchUnmatchedClients({ limit: 50 }),
  });

  const util = utilQuery.data?.data || {};
  const clients = unmatchedQuery.data?.data?.clients || [];

  const metrics = [
    { label: 'Open jobs', value: util.jobs?.open },
    { label: 'In progress', value: util.jobs?.inProgress },
    { label: 'Filled jobs', value: util.jobs?.filled },
    { label: 'Workers with slots', value: util.workers?.withAvailability },
    { label: 'Currently assigned', value: util.workers?.currentlyAssigned },
    {
      label: 'Utilization',
      value:
        util.workers?.utilizationRatePercent != null
          ? `${util.workers.utilizationRatePercent}%`
          : null,
    },
    { label: 'Pending applicants', value: util.applicants?.pending },
    { label: 'Shortlisted', value: util.applicants?.shortlisted },
  ];

  return (
    <AdminPage>
      <AdminBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
          { label: 'Matching', onClick: () => navigate('/admin/matching') },
          { label: 'Utilization' },
        ]}
      />
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-display-xs font-semibold text-fg-primary">Utilization & unmatched</h1>
          <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
            Pipeline load versus available workers, and verified clients without an active match.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="md"
          loading={utilQuery.isFetching || unmatchedQuery.isFetching}
          onClick={() => {
            utilQuery.refetch();
            unmatchedQuery.refetch();
          }}
        >
          Refresh
        </Button>
      </header>

      <ul className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((m) => (
          <li
            key={m.label}
            className="rounded-sm border border-border-default bg-bg-primary px-4 py-4"
          >
            <p className="text-body-sm text-fg-secondary">{m.label}</p>
            <p className="mt-1 text-display-xs font-semibold tabular-nums text-fg-primary">
              {utilQuery.isLoading ? '—' : String(m.value ?? 0)}
            </p>
          </li>
        ))}
      </ul>

      <section aria-labelledby="unmatched-heading">
        <h2 id="unmatched-heading" className="mb-3 text-body-md font-semibold text-fg-primary">
          Unmatched clients
        </h2>
        <Table aria-label="Unmatched clients" containerClassName="min-h-0 flex-1">
          <TableHeader>
            <TableRow>
              <TableHead>Client</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Readiness</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {unmatchedQuery.isLoading ? (
              <TableRow>
                <TableCell colSpan={5}>Loading…</TableCell>
              </TableRow>
            ) : clients.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5}>No unmatched verified clients right now.</TableCell>
              </TableRow>
            ) : (
              clients.map((c) => (
                <TableRow key={c.clientProfileId}>
                  <TableCell>
                    <p className="text-body-md font-medium text-fg-primary">
                      {getClientDisplayName(c)}
                    </p>
                    <p className="text-body-sm text-fg-secondary">{c.user?.email || '—'}</p>
                  </TableCell>
                  <TableCell>
                    <Badge size="lg" fill="subtle" variant="gray">
                      {c.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge
                      size="lg"
                      fill="subtle"
                      variant={c.readiness?.readyForMatching ? 'success' : 'warning'}
                    >
                      {c.readiness?.readyForMatching ? 'Ready' : 'Not ready'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-body-sm">{c.suburb || '—'}</TableCell>
                  <TableCell>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => navigate(`/admin/clients/${c.clientProfileId}`)}
                    >
                      Open
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>
    </AdminPage>
  );
};

export default MatchingUtilization;
