import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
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
import OpsEmptyState from '../../../components/admin/OpsEmptyState';
import OpsPaginationFooter from '../../../components/admin/OpsPaginationFooter';
import { filterSelectClass } from '../../../components/admin/RecordCard';
import { FormDrawer } from '../../../components/ui/dialog';
import { opsQueryDefaults } from '../../../hooks/useOpsQueryDefaults';
import {
  fetchMatchingAssignment,
  fetchMatchingAssignments,
  refreshAssignmentSnapshot,
} from '../../../api/adminOps';

const STATUS_OPTIONS = [
  { value: '', label: 'Open + filled' },
  { value: 'open', label: 'Open' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'filled', label: 'Filled' },
];

const statusVariant = (s) => {
  if (s === 'filled') return 'success';
  if (s === 'open' || s === 'in-progress') return 'brand';
  return 'gray';
};

const MatchingAssignments = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [selectedJobId, setSelectedJobId] = useState(null);

  useEffect(() => {
    document.title = 'Matching & assignments | Admin';
  }, []);

  const listQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-matching-assignments', status, page, limit],
    queryFn: () =>
      fetchMatchingAssignments({
        status: status || undefined,
        page,
        limit,
      }),
  });

  const detailQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-matching-assignment', selectedJobId],
    queryFn: () => fetchMatchingAssignment(selectedJobId),
    enabled: Boolean(selectedJobId),
  });

  const job = detailQuery.data?.data?.job;
  const snapshot = job?.complianceSnapshot;
  const serviceType = job?.supportDetails?.categories?.[0];
  const jurisdiction = job?.location?.state || job?.supportDetails?.serviceRegions?.[0];

  const snapshotMutation = useMutation({
    mutationFn: (jobId) =>
      refreshAssignmentSnapshot(jobId, {
        serviceType: serviceType || undefined,
        jurisdiction: jurisdiction || undefined,
      }),
    onSuccess: () => {
      toast.success('Compliance snapshot captured');
      queryClient.invalidateQueries({ queryKey: ['admin-matching-assignments'] });
      queryClient.invalidateQueries({ queryKey: ['admin-matching-assignment', selectedJobId] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Snapshot failed');
    },
  });

  const rows = listQuery.data?.data?.assignments || [];
  const pagination = listQuery.data?.data?.pagination || {};

  return (
    <AdminPage mainClassName="overflow-hidden pb-4" contentClassName="min-h-0 flex-1 gap-4">
      <div className="shrink-0">
        <AdminBreadcrumb
          items={[
            { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
            { label: 'Matching & assignments' },
          ]}
        />
        <header className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-display-xs font-semibold text-fg-primary">Matching & assignments</h1>
            <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
              Job pipeline across open, shortlisted, and filled roles. Hire captures a compliance snapshot
              for audit.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => navigate('/admin/matching/utilization')}
            >
              Utilization
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => navigate('/admin/availability')}
            >
              Availability
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              loading={listQuery.isFetching}
              onClick={() => listQuery.refetch()}
            >
              Refresh
            </Button>
          </div>
        </header>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="text-body-sm font-medium text-fg-secondary">
            Status
            <select
              className={`${filterSelectClass} mt-1.5 min-w-[12rem]`}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by job status"
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value || 'all'} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <Table
        aria-label="Matching assignments"
        className="min-w-[960px]"
        containerClassName="min-h-0 flex-1"
        footer={
          <OpsPaginationFooter
            page={pagination.page || page}
            totalPages={pagination.totalPages || 1}
            total={pagination.total}
            limit={limit}
            onPageChange={setPage}
            onLimitChange={(n) => {
              setLimit(n);
              setPage(1);
            }}
          />
        }
      >
        <TableHeader>
          <TableRow>
            <TableHead>Job</TableHead>
            <TableHead>Client</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Applicants</TableHead>
            <TableHead>Selected worker</TableHead>
            <TableHead>Snapshot</TableHead>
            <TableHead>Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {listQuery.isLoading ? (
            <TableRow>
              <TableCell colSpan={7}>
                <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
              </TableCell>
            </TableRow>
          ) : rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7}>
                <OpsEmptyState
                  title="No assignments in this filter"
                  description="Open jobs and filled roles appear here once clients post workforce needs."
                />
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => {
              const clientName =
                row.clientProfile?.organizationName ||
                [row.employer?.firstName, row.employer?.lastName].filter(Boolean).join(' ') ||
                '—';
              const workerName = row.selectedWorker
                ? [row.selectedWorker.firstName, row.selectedWorker.lastName]
                    .filter(Boolean)
                    .join(' ')
                : '—';
              return (
                <TableRow key={row.jobId}>
                  <TableCell>
                    <p className="text-body-md font-medium text-fg-primary">{row.title}</p>
                    <p className="text-body-sm text-fg-secondary">
                      {row.location?.suburb || '—'}
                      {row.location?.state ? `, ${row.location.state}` : ''}
                    </p>
                  </TableCell>
                  <TableCell className="text-body-sm">{clientName}</TableCell>
                  <TableCell>
                    <Badge size="lg" fill="subtle" variant={statusVariant(row.status)}>
                      {row.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="tabular-nums text-body-sm">
                    {row.applicantCounts?.total ?? 0}
                    {row.applicantCounts?.shortlisted
                      ? ` · ${row.applicantCounts.shortlisted} shortlisted`
                      : ''}
                  </TableCell>
                  <TableCell className="text-body-sm">{workerName}</TableCell>
                  <TableCell>
                    {row.hasComplianceSnapshot ? (
                      <Badge
                        size="lg"
                        fill="subtle"
                        variant={row.complianceEligible === false ? 'warning' : 'success'}
                      >
                        {row.complianceEligible === false ? 'Captured (flags)' : 'Captured'}
                      </Badge>
                    ) : (
                      <Badge size="lg" fill="subtle" variant="gray">
                        None
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setSelectedJobId(row.jobId)}
                    >
                      View
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>

      <FormDrawer
        open={Boolean(selectedJobId)}
        onOpenChange={(open) => {
          if (!open) setSelectedJobId(null);
        }}
        title={job?.title || 'Assignment'}
        description={
          job
            ? `Status ${job.status}${
                job.selectedWorker
                  ? ` · Hired ${[job.selectedWorker.firstName, job.selectedWorker.lastName]
                      .filter(Boolean)
                      .join(' ')}`
                  : ''
              }`
            : 'Loading…'
        }
        footer={
          job?.selectedWorker ? (
            <Button
              type="button"
              variant="primary"
              size="md"
              loading={snapshotMutation.isPending}
              onClick={() => snapshotMutation.mutate(selectedJobId)}
            >
              {snapshot ? 'Refresh snapshot' : 'Capture snapshot'}
            </Button>
          ) : null
        }
      >
        {detailQuery.isLoading ? (
          <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
        ) : job ? (
          <div className="flex flex-col gap-5">
            <div>
              <h3 className="text-body-sm font-semibold text-fg-primary">Applicants</h3>
              <ul className="mt-2 flex flex-col gap-2">
                {(job.applicants || []).length === 0 ? (
                  <li className="text-body-sm text-fg-secondary">No applicants yet.</li>
                ) : (
                  (job.applicants || []).map((a) => (
                    <li
                      key={String(a.worker?._id || a.worker)}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-border-default py-2 last:border-0"
                    >
                      <span className="text-body-sm text-fg-primary">
                        {[a.worker?.firstName, a.worker?.lastName].filter(Boolean).join(' ') ||
                          'Worker'}
                        {a.matchScore != null ? ` · ${Math.round(a.matchScore)}%` : ''}
                      </span>
                      <Badge size="lg" fill="subtle" variant="gray">
                        {a.status}
                      </Badge>
                    </li>
                  ))
                )}
              </ul>
            </div>

            <div>
              <h3 className="text-body-sm font-semibold text-fg-primary">Compliance snapshot</h3>
              <p className="mt-1 text-body-sm text-fg-secondary">
                Context:{' '}
                {[serviceType, jurisdiction].filter(Boolean).join(' · ') || 'No job category/state'}
              </p>
              {snapshot ? (
                <>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Badge
                      size="lg"
                      fill="subtle"
                      variant={snapshot.eligible ? 'success' : 'error'}
                    >
                      {snapshot.eligible ? 'Eligible at hire' : 'Ineligible at hire'}
                    </Badge>
                    <span className="text-body-sm text-fg-secondary">
                      {snapshot.policyVersion} ·{' '}
                      {snapshot.capturedAt
                        ? new Date(snapshot.capturedAt).toLocaleString()
                        : '—'}
                    </span>
                  </div>
                  {(snapshot.dimensions?.compliance?.appliedRequirementCodes || []).length > 0 ? (
                    <p className="mt-2 text-body-sm text-fg-secondary">
                      Requirements applied:{' '}
                      {(snapshot.dimensions.compliance.appliedRequirementCodes || []).join(', ')}
                    </p>
                  ) : null}
                  {(snapshot.blockers || []).length > 0 ? (
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-body-sm text-fg-error">
                      {snapshot.blockers.map((b) => (
                        <li key={b.code}>{b.reason || b.code}</li>
                      ))}
                    </ul>
                  ) : null}
                </>
              ) : (
                <p className="mt-2 text-body-sm text-fg-secondary">
                  No snapshot yet. Capture after a worker is selected.
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-body-sm text-fg-error">Could not load assignment.</p>
        )}
      </FormDrawer>
    </AdminPage>
  );
};

export default MatchingAssignments;
