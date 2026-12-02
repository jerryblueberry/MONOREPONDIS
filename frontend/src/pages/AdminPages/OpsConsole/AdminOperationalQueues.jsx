import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import OpsEmptyState from '../../../components/admin/OpsEmptyState';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { FormDrawer } from '../../../components/ui/dialog';
import { TextField } from '../../../components/ui/fields/TextField';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import {
  fetchCorrectionQueue,
  fetchOperationalQueues,
  resolveCorrectionRequest,
} from '../../../api/adminOps';
import { opsQueryDefaults } from '../../../hooks/useOpsQueryDefaults';

const priorityVariant = (p) => {
  if (p === 'URGENT') return 'error';
  if (p === 'HIGH') return 'warning';
  return 'gray';
};

const AdminOperationalQueues = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const focusCorrections = params.get('focus') === 'corrections';
  const [resolveTarget, setResolveTarget] = useState(null);
  const [resolveNote, setResolveNote] = useState('');

  useEffect(() => {
    document.title = 'Operational queues | Admin';
  }, []);

  const queuesQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-ops-queues'],
    queryFn: fetchOperationalQueues,
  });

  const correctionsQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-correction-queue'],
    queryFn: () => fetchCorrectionQueue({ limit: 25 }),
  });

  const resolveMutation = useMutation({
    mutationFn: ({ noteId, requestId, decision, note }) =>
      resolveCorrectionRequest(noteId, requestId, { decision, note }),
    onSuccess: (_data, vars) => {
      toast.success(vars.decision === 'resolve' ? 'Correction resolved' : 'Correction declined');
      setResolveTarget(null);
      setResolveNote('');
      queryClient.invalidateQueries({ queryKey: ['admin-correction-queue'] });
      queryClient.invalidateQueries({ queryKey: ['admin-ops-queues'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Resolve failed'),
  });

  const queues = queuesQuery.data?.data?.queues || [];
  const corrections = correctionsQuery.data?.data?.items || [];
  const openRequest = resolveTarget?.openRequests?.[0];

  return (
    <AdminPage>
      <AdminBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
          { label: 'Operational queues' },
        ]}
      />
      <header className="mb-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-display-xs font-semibold text-fg-primary">Operational queues</h1>
          <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
            What needs attention today across clients, workers, care records, and credentials.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="md"
          loading={queuesQuery.isFetching}
          onClick={() => {
            queuesQuery.refetch();
            correctionsQuery.refetch();
          }}
        >
          Refresh
        </Button>
      </header>

      {queuesQuery.isError ? (
        <p className="text-body-sm text-fg-error" role="alert">
          Could not load queues.
        </p>
      ) : null}

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {queuesQuery.isLoading
          ? Array.from({ length: 6 }).map((_, i) => (
              <li
                key={i}
                className="h-24 animate-pulse rounded-sm border border-border-default bg-bg-primary"
              />
            ))
          : queues.map((q) => (
              <li key={q.key}>
                <button
                  type="button"
                  onClick={() => navigate(q.deepLink)}
                  className="flex w-full cursor-pointer flex-col gap-2 rounded-sm border border-border-default bg-bg-primary px-4 py-4 text-left transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-body-md font-medium text-fg-primary">{q.label}</span>
                    <Badge size="lg" fill="subtle" variant={priorityVariant(q.priority)}>
                      {q.priority}
                    </Badge>
                  </div>
                  <p className="text-display-xs font-semibold tabular-nums text-fg-brand">{q.count}</p>
                </button>
              </li>
            ))}
      </ul>

      <section
        id="corrections"
        aria-labelledby="corrections-heading"
        className={focusCorrections ? 'scroll-mt-4' : undefined}
      >
        <h2 id="corrections-heading" className="text-body-md font-semibold text-fg-primary">
          Open correction requests
        </h2>
        <p className="mt-1 text-body-sm text-fg-secondary">
          Resolve or decline open requests here, or open the note for full context.
        </p>
        <div className="mt-4 min-h-0">
          <Table aria-label="Correction requests" className="min-w-[720px]" containerClassName="min-h-0">
            <TableHeader>
              <TableRow>
                <TableHead>Note</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Open</TableHead>
                <TableHead>Updated</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {correctionsQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={5}>
                    <div className="h-4 w-1/2 animate-pulse rounded-sm bg-bg-tertiary" />
                  </TableCell>
                </TableRow>
              ) : corrections.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5}>
                    <OpsEmptyState
                      title="No open correction requests"
                      description="When clients or admins request a note correction, they appear here."
                    />
                  </TableCell>
                </TableRow>
              ) : (
                corrections.map((row) => (
                  <TableRow key={row.noteId}>
                    <TableCell className="text-body-md">{row.title || '—'}</TableCell>
                    <TableCell className="text-body-sm">{row.clientName || '—'}</TableCell>
                    <TableCell className="tabular-nums">{row.openRequests?.length ?? 0}</TableCell>
                    <TableCell className="text-body-sm tabular-nums">
                      {row.updatedAt ? new Date(row.updatedAt).toLocaleDateString() : '—'}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setResolveTarget(row);
                            setResolveNote('');
                          }}
                          disabled={!row.openRequests?.length}
                        >
                          Resolve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => navigate(row.deepLink || '/time-sheets?view=progress-notes')}
                        >
                          Open note
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      <FormDrawer
        open={Boolean(resolveTarget)}
        onOpenChange={(open) => {
          if (!open) setResolveTarget(null);
        }}
        title="Resolve correction request"
        description={
          resolveTarget
            ? `${resolveTarget.title || 'Progress note'} · ${resolveTarget.clientName || 'Client'}`
            : undefined
        }
        footer={
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              size="md"
              loading={resolveMutation.isPending}
              disabled={!openRequest}
              onClick={() =>
                resolveMutation.mutate({
                  noteId: resolveTarget.noteId,
                  requestId: openRequest._id || openRequest.id,
                  decision: 'decline',
                  note: resolveNote,
                })
              }
            >
              Decline
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              loading={resolveMutation.isPending}
              disabled={!openRequest}
              onClick={() =>
                resolveMutation.mutate({
                  noteId: resolveTarget.noteId,
                  requestId: openRequest._id || openRequest.id,
                  decision: 'resolve',
                  note: resolveNote,
                })
              }
            >
              Mark resolved
            </Button>
          </div>
        }
      >
        {openRequest ? (
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-body-sm font-medium text-fg-secondary">Request</p>
              <p className="mt-1 text-body-md text-fg-primary">
                {openRequest.reason || openRequest.notes || 'No reason provided'}
              </p>
            </div>
            <TextField
              label="Admin note (optional)"
              value={resolveNote}
              onChange={(e) => setResolveNote(e.target.value)}
              placeholder="Visible on the note audit trail"
            />
          </div>
        ) : (
          <p className="text-body-sm text-fg-secondary">No open request on this note.</p>
        )}
      </FormDrawer>
    </AdminPage>
  );
};

export default AdminOperationalQueues;
