import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import AdminSettingsShell from './AdminSettingsShell';
import { RecordCard, RecordRows, actionClass } from '../../../components/admin/RecordCard';
import { Badge } from '../../../components/ui/badge';
import { fetchAdminDashboardKpis, ADMIN_DASHBOARD_STALE_MS } from '../../../api/adminDashboard';

const AdminGeneralSettings = () => {
  const navigate = useNavigate();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-dashboard-kpis', '30d'],
    queryFn: () => fetchAdminDashboardKpis('30d'),
    staleTime: ADMIN_DASHBOARD_STALE_MS,
  });

  const metrics = data || {};

  return (
    <AdminSettingsShell
      title="General"
      description="Operations overview for verification, care records, and compliance. Platform email/SMS/API keys are not configured here yet — use the linked queues."
    >
      <section className="grid gap-4 lg:grid-cols-2">
        <RecordCard title="Verification queues">
          {isLoading ? (
            <p className="text-body-sm text-fg-secondary">Loading…</p>
          ) : isError ? (
            <div className="text-body-sm text-fg-error" role="alert">
              <p>Could not load queue counts.</p>
              <button type="button" className={`${actionClass} mt-2`} onClick={() => refetch()}>
                Try again
              </button>
            </div>
          ) : (
            <>
              <RecordRows
                rows={[
                  ['Clients awaiting verification', String(metrics.submittedClients ?? 0)],
                  ['Pending timesheets', String(metrics.pendingTimesheets ?? 0)],
                  ['Pending references', String(metrics.pendingReferences ?? 0)],
                ]}
              />
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={actionClass}
                  onClick={() => navigate('/admin/clients?status=submitted')}
                >
                  Review clients
                </button>
                <button type="button" className={actionClass} onClick={() => navigate('/time-sheets')}>
                  Review timesheets
                </button>
                <button
                  type="button"
                  className={actionClass}
                  onClick={() => navigate('/time-sheets?view=progress-notes')}
                >
                  Progress notes
                </button>
              </div>
            </>
          )}
        </RecordCard>

        <RecordCard title="Compliance surfaces">
          <RecordRows
            rows={[
              ['Care record audit logs', 'Timesheet + progress note events'],
              ['Account activity', 'On user detail — settings & password changes'],
              ['Client consents', 'Shown on client detail before verify'],
            ]}
          />
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className={actionClass}
              onClick={() => navigate('/admin/care-record-logs')}
            >
              Open care logs
            </button>
            <button type="button" className={actionClass} onClick={() => navigate('/admin/users')}>
              All users
            </button>
          </div>
        </RecordCard>

        <RecordCard title="Role portals (interrelated)">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="brand" size="lg">Client</Badge>
              <p className="text-body-sm text-fg-secondary">
                Settings: general, locale, notifications, consents, security
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="gray" size="lg">Worker</Badge>
              <p className="text-body-sm text-fg-secondary">
                Profile + notifications inbox today — dedicated settings still to ship
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success" size="lg">Admin</Badge>
              <p className="text-body-sm text-fg-secondary">
                This page + security password; ops queues above
              </p>
            </div>
          </div>
        </RecordCard>
      </section>
    </AdminSettingsShell>
  );
};

export default AdminGeneralSettings;
