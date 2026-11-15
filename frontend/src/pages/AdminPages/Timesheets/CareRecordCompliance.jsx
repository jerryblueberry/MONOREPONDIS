import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { AlertTriangle, FileWarning, ShieldAlert } from 'lucide-react';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import ComplianceIcons from '../../../components/careRecord/ComplianceIcons';
import StatusChip from '../../../components/careRecord/StatusChip';
import { messageForBlocker } from '../../../constants/careRecordBlockers';
import { Button } from '../../../components/ui/button/button';
import api from '../../../api/axios';

export default function CareRecordCompliance() {
  const navigate = useNavigate();
  const query = useQuery({
    queryKey: ['care-record-compliance'],
    queryFn: async () => {
      const res = await api.get('/care-record/dashboard');
      return res.data?.data;
    },
    staleTime: 30_000,
  });

  useEffect(() => {
    document.title = 'Compliance | Admin';
  }, []);

  const data = query.data;
  const counts = data?.counts || {};

  return (
    <AdminPage>
      <AdminBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
          { label: 'Care records', onClick: () => navigate('/time-sheets') },
          { label: 'Compliance' },
        ]}
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-display-xs font-semibold text-fg-primary">Care-record compliance</h1>
          <p className="mt-1 text-body-sm text-fg-secondary">
            Policy version {data?.policyVersion || '—'} · overdue notes, missing ack, returned over
            48h, incident SLA
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="cursor-pointer"
            onClick={() => navigate('/admin/care-record-policy')}
          >
            Policy settings
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="cursor-pointer"
            onClick={() => navigate('/time-sheets?status=submitted')}
          >
            Open submitted timesheets
          </Button>
        </div>
      </div>

      <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: 'Missing acknowledgement',
            value: counts.missingAck,
            Icon: ShieldAlert,
            href: '/time-sheets?status=submitted',
          },
          {
            label: 'Returned over 48h',
            value: counts.returnedStale,
            Icon: FileWarning,
            href: '/time-sheets?status=returned',
          },
          {
            label: 'Late notes',
            value: counts.lateNotes,
            Icon: AlertTriangle,
            href: '/time-sheets?view=progress-notes',
          },
          {
            label: 'Incident queue',
            value: counts.incidentQueue,
            Icon: AlertTriangle,
            href: '/time-sheets?view=progress-notes',
          },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            className="cursor-pointer border border-border-default bg-bg-primary px-4 py-3 text-left hover:border-border-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
            onClick={() => navigate(card.href)}
          >
            <div className="flex items-center gap-2 text-fg-secondary">
              <card.Icon className="size-4 shrink-0" aria-hidden />
              <span className="text-body-sm">{card.label}</span>
            </div>
            <p className="mt-2 text-display-xs tabular-nums text-fg-primary">
              {card.value ?? '—'}
            </p>
          </button>
        ))}
      </div>

      <section className="mt-2">
        <h2 className="text-body-md font-medium text-fg-primary">Blocked approvals</h2>
        <p className="mt-1 text-body-sm text-fg-secondary">
          Sessions that cannot be approved until care-record gates are cleared.
        </p>
        <ul className="mt-3 divide-y divide-border-default border border-border-default bg-bg-primary">
          {(data?.blockedSample || []).map((row) => {
            const blockers = row.compliance?.blockers || [];
            return (
              <li
                key={row._id}
                className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1.5">
                  <p className="text-body-md text-fg-primary">{row.clientName || 'Session'}</p>
                  <StatusChip status={row.status} />
                  {blockers.length > 0 ? (
                    <ul className="space-y-1">
                      {blockers.slice(0, 3).map((b) => (
                        <li key={b.code || b.message} className="text-body-sm text-fg-error">
                          {messageForBlocker(b.code, b.message)}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <ComplianceIcons compliance={row.compliance} />
                  <Button
                    type="button"
                    variant="tertiary"
                    size="sm"
                    className="cursor-pointer"
                    onClick={() => navigate(`/time-sheets?timesheetId=${row._id}`)}
                  >
                    Open
                  </Button>
                </div>
              </li>
            );
          })}
          {!query.isLoading && !(data?.blockedSample || []).length && (
            <li className="px-4 py-6 text-body-sm text-fg-secondary">
              No blocked rows in sample.
            </li>
          )}
          {query.isLoading ? (
            <li className="px-4 py-6 text-body-sm text-fg-secondary">Loading…</li>
          ) : null}
        </ul>
      </section>

      <section className="mt-2">
        <h2 className="text-body-md font-medium text-fg-primary">Incident priority queue</h2>
        <ul className="mt-3 divide-y divide-border-default border border-border-default bg-bg-primary">
          {(data?.incidents || []).map((note) => (
            <li
              key={note._id}
              className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-body-md text-fg-primary">{note.title}</p>
                <p className="text-body-sm text-fg-secondary">
                  SLA due{' '}
                  {note.incidentSlaDueAt
                    ? new Date(note.incidentSlaDueAt).toLocaleString()
                    : '—'}
                  {note.incidentSlaBreachedAt ? ' · Breached' : ''}
                </p>
              </div>
              {note.clientName ? (
                <p className="text-body-sm text-fg-secondary">{note.clientName}</p>
              ) : null}
            </li>
          ))}
          {!query.isLoading && !(data?.incidents || []).length && (
            <li className="px-4 py-6 text-body-sm text-fg-secondary">No open incidents.</li>
          )}
        </ul>
      </section>
    </AdminPage>
  );
}
