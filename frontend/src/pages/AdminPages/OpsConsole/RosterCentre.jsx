import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { AlertTriangle, Check, Clock3, Send } from 'lucide-react';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import OpsEmptyState from '../../../components/admin/OpsEmptyState';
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
import DisplayStatusBadge from '../../../components/rostering/DisplayStatusBadge';
import { opsQueryDefaults } from '../../../hooks/useOpsQueryDefaults';
import {
  approveAssignment,
  fetchAdminShift,
  fetchAdminShifts,
  fetchApprovals,
  fetchRosterRisk,
  matchAdminShift,
  offerAdminShift,
  rejectAssignment,
} from '../../../api/rostering';

const VIEWS = [
  { id: 'agenda', label: 'Agenda' },
  { id: 'week', label: 'Week' },
  { id: 'unfilled', label: 'Unfilled' },
  { id: 'approvals', label: 'Approvals' },
];

const startOfWeek = (date) => {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + diff);
  return d;
};

const formatWhen = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-AU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
};

const urgencyBucket = (startAt, now = new Date()) => {
  const ms = new Date(startAt).getTime() - now.getTime();
  const h = ms / 3600000;
  if (h <= 24) return 'lt24';
  if (h <= 72) return 'lt72';
  return 'later';
};

const RosterCentre = () => {
  const queryClient = useQueryClient();
  const [view, setView] = useState('agenda');
  const [selectedId, setSelectedId] = useState(null);
  const weekStart = useMemo(() => startOfWeek(new Date()), []);
  const weekEnd = useMemo(() => {
    const end = new Date(weekStart);
    end.setDate(end.getDate() + 7);
    return end;
  }, [weekStart]);

  useEffect(() => {
    document.title = 'Roster | Admin';
  }, []);

  const shiftsQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-roster-shifts', weekStart.toISOString()],
    queryFn: () =>
      fetchAdminShifts({
        from: weekStart.toISOString(),
        to: weekEnd.toISOString(),
        limit: 200,
      }),
  });

  const approvalsQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-roster-approvals'],
    queryFn: fetchApprovals,
  });

  const riskQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-roster-risk'],
    queryFn: fetchRosterRisk,
  });

  const detailQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-roster-shift', selectedId],
    queryFn: () => fetchAdminShift(selectedId),
    enabled: Boolean(selectedId),
  });

  const matchMutation = useMutation({
    mutationFn: () => matchAdminShift(selectedId),
    onError: (err) => toast.error(err?.response?.data?.message || 'Match failed'),
  });

  const offerMutation = useMutation({
    mutationFn: (workerId) => offerAdminShift(selectedId, [workerId]),
    onSuccess: () => {
      toast.success('Offer sent');
      queryClient.invalidateQueries({ queryKey: ['admin-roster-shifts'] });
      queryClient.invalidateQueries({ queryKey: ['admin-roster-shift', selectedId] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Offer failed'),
  });

  const approveMutation = useMutation({
    mutationFn: (assignmentId) =>
      approveAssignment(assignmentId, { idempotencyKey: `approve-${assignmentId}-${Date.now()}` }),
    onSuccess: () => {
      toast.success('Assignment confirmed');
      queryClient.invalidateQueries({ queryKey: ['admin-roster-approvals'] });
      queryClient.invalidateQueries({ queryKey: ['admin-roster-shifts'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Approve failed'),
  });

  const rejectMutation = useMutation({
    mutationFn: (assignmentId) =>
      rejectAssignment(assignmentId, {
        reasonCode: 'ADMIN_OPERATIONAL',
        reasonText: 'Rejected from approvals queue',
        idempotencyKey: `reject-${assignmentId}-${Date.now()}`,
      }),
    onSuccess: () => {
      toast.success('Assignment rejected');
      queryClient.invalidateQueries({ queryKey: ['admin-roster-approvals'] });
    },
    onError: (err) => toast.error(err?.response?.data?.message || 'Reject failed'),
  });

  const shifts = shiftsQuery.data?.data || [];
  const approvals = approvalsQuery.data?.data || [];
  const risk = riskQuery.data?.data || {};

  const unfilled = shifts.filter((s) =>
    ['OPEN', 'OFFERED', 'NEEDS_REVIEW', 'REPLACEMENT_REQUIRED'].includes(s.status),
  );

  const unfilledGroups = {
    lt24: unfilled.filter((s) => urgencyBucket(s.startAt) === 'lt24'),
    lt72: unfilled.filter((s) => urgencyBucket(s.startAt) === 'lt72'),
    later: unfilled.filter((s) => urgencyBucket(s.startAt) === 'later'),
  };

  return (
    <AdminPage>
      <AdminBreadcrumb
        items={[
          { label: 'Admin', to: '/admin-dashboard' },
          { label: 'Roster' },
        ]}
      />
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-display-xs font-semibold text-fg-primary">Roster</h1>
            <p className="mt-1 text-body-sm text-fg-secondary">
              Central shifts, offers, and approvals. Timezone shown per shift.
            </p>
          </div>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Roster views">
            {VIEWS.map((item) => (
              <Button
                key={item.id}
                type="button"
                size="md"
                variant={view === item.id ? 'primary' : 'secondary'}
                aria-pressed={view === item.id}
                onClick={() => setView(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </header>

        <section
          aria-label="Risk snapshot"
          className="grid grid-cols-2 gap-3 md:grid-cols-4"
        >
          <div className="rounded-sm border border-border-default bg-bg-elevated px-3 py-3">
            <p className="text-body-sm text-fg-secondary">Unfilled &lt;24h</p>
            <p className="mt-1 text-body-md font-semibold tabular-nums text-fg-primary">
              {risk.unfilledWithin24h ?? '—'}
            </p>
          </div>
          <div className="rounded-sm border border-border-default bg-bg-elevated px-3 py-3">
            <p className="text-body-sm text-fg-secondary">Unfilled &lt;72h</p>
            <p className="mt-1 text-body-md font-semibold tabular-nums text-fg-primary">
              {risk.unfilledWithin72h ?? '—'}
            </p>
          </div>
          <div className="rounded-sm border border-border-default bg-bg-elevated px-3 py-3">
            <p className="text-body-sm text-fg-secondary">Pending approvals</p>
            <p className="mt-1 text-body-md font-semibold tabular-nums text-fg-primary">
              {risk.pendingApprovals ?? '—'}
            </p>
          </div>
          <div className="rounded-sm border border-border-default bg-bg-elevated px-3 py-3">
            <p className="text-body-sm text-fg-secondary">Stale &gt;4h</p>
            <p className="mt-1 text-body-md font-semibold tabular-nums text-fg-primary">
              {risk.staleApprovalsOlderThan4h ?? '—'}
            </p>
          </div>
        </section>

        {view === 'approvals' ? (
          <section aria-label="Approvals queue">
            {!approvals.length ? (
              <OpsEmptyState
                title="No approvals waiting"
                description="Accepted offers appear here until you confirm or reject."
              />
            ) : (
              <Table aria-label="Approvals">
                <TableHeader>
                  <TableRow>
                    <TableHead>Shift start</TableHead>
                    <TableHead>Waiting</TableHead>
                    <TableHead>Worker</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {approvals.map((row) => (
                    <TableRow key={row.assignment?._id}>
                      <TableCell className="tabular-nums">
                        {formatWhen(row.shiftStartAt)}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {Math.round((row.waitingMs || 0) / 3600000)}h
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {String(row.assignment?.workerId || '').slice(-6)}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="md"
                            variant="primary"
                            leadingIcon={<Check aria-hidden="true" />}
                            onClick={() => approveMutation.mutate(row.assignment._id)}
                          >
                            Approve
                          </Button>
                          <Button
                            type="button"
                            size="md"
                            variant="secondary"
                            onClick={() => rejectMutation.mutate(row.assignment._id)}
                          >
                            Reject
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </section>
        ) : null}

        {view === 'unfilled' ? (
          <section aria-label="Unfilled board" className="grid gap-4 lg:grid-cols-3">
            {[
              { key: 'lt24', title: 'Starts < 24h', icon: AlertTriangle },
              { key: 'lt72', title: 'Starts < 72h', icon: Clock3 },
              { key: 'later', title: 'Later', icon: Send },
            ].map((col) => (
              <div
                key={col.key}
                className="rounded-sm border border-border-default bg-bg-elevated p-3"
              >
                <h2 className="flex items-center gap-2 text-body-md font-semibold text-fg-primary">
                  <col.icon className="size-4" aria-hidden="true" />
                  {col.title}
                </h2>
                <ul className="mt-3 space-y-2">
                  {(unfilledGroups[col.key] || []).map((shift) => (
                    <li key={shift._id || shift.id}>
                      <button
                        type="button"
                        className="w-full cursor-pointer rounded-sm border border-border-default px-3 py-2 text-left hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                        onClick={() => setSelectedId(shift._id || shift.id)}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-body-sm font-medium text-fg-primary">
                            {shift.serviceType}
                          </span>
                          <DisplayStatusBadge shift={shift} />
                        </div>
                        <p className="mt-1 text-body-sm tabular-nums text-fg-secondary">
                          {formatWhen(shift.startAt)} · {shift.timezone}
                        </p>
                      </button>
                    </li>
                  ))}
                  {!unfilledGroups[col.key]?.length ? (
                    <li className="text-body-sm text-fg-secondary">None</li>
                  ) : null}
                </ul>
              </div>
            ))}
          </section>
        ) : null}

        {view === 'agenda' || view === 'week' ? (
          <section aria-label="Shift list">
            {shiftsQuery.isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded-sm bg-bg-tertiary" />
                ))}
              </div>
            ) : !shifts.length ? (
              <OpsEmptyState
                title="No shifts this week"
                description="Create a one-off shift to start offering workers."
              />
            ) : (
              <Table aria-label="Roster shifts">
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>Service</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Timezone</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shifts.map((shift) => (
                    <TableRow
                      key={shift._id || shift.id}
                      className="cursor-pointer"
                      onClick={() => setSelectedId(shift._id || shift.id)}
                    >
                      <TableCell className="tabular-nums">{formatWhen(shift.startAt)}</TableCell>
                      <TableCell>{shift.serviceType}</TableCell>
                      <TableCell>
                        <DisplayStatusBadge shift={shift} />
                      </TableCell>
                      <TableCell className="text-body-sm text-fg-secondary">
                        {shift.timezone}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </section>
        ) : null}

        {selectedId ? (
          <aside
            className="rounded-sm border border-border-default bg-bg-elevated p-4"
            aria-label="Shift detail"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-body-md font-semibold text-fg-primary">Shift detail</h2>
              <Button type="button" variant="link" size="md" onClick={() => setSelectedId(null)}>
                Close
              </Button>
            </div>
            {detailQuery.isLoading ? (
              <p className="mt-3 text-body-sm text-fg-secondary">Loading…</p>
            ) : (
              <div className="mt-3 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <DisplayStatusBadge shift={detailQuery.data?.data?.shift} />
                  <Badge size="lg" variant="gray" fill="subtle">
                    {detailQuery.data?.data?.shift?.timezone}
                  </Badge>
                </div>
                <p className="text-body-sm text-fg-secondary">
                  {formatWhen(detailQuery.data?.data?.shift?.startAt)} →{' '}
                  {formatWhen(detailQuery.data?.data?.shift?.endAt)}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="md"
                    variant="secondary"
                    onClick={() => matchMutation.mutate()}
                  >
                    Match candidates
                  </Button>
                </div>
                {matchMutation.data?.data?.length ? (
                  <ul className="divide-y divide-border-default border-t border-border-default">
                    {matchMutation.data.data.slice(0, 8).map((row) => (
                      <li
                        key={row.workerId}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-body-sm font-medium text-fg-primary">
                            Worker …{String(row.workerId).slice(-6)} · score {row.score}
                          </p>
                          <p className="text-body-sm text-fg-secondary">
                            {row.eligible
                              ? row.reasons?.[0] || 'Eligible'
                              : row.ineligibility?.[0] || 'Ineligible'}
                          </p>
                        </div>
                        {row.eligible ? (
                          <Button
                            type="button"
                            size="md"
                            variant="primary"
                            onClick={() => offerMutation.mutate(row.workerId)}
                          >
                            Offer
                          </Button>
                        ) : (
                          <Badge size="lg" variant="error" fill="subtle">
                            Blocked
                          </Badge>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            )}
          </aside>
        ) : null}
      </div>
    </AdminPage>
  );
};

export default RosterCentre;
