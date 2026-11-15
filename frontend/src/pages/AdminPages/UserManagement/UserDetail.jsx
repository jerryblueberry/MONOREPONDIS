import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import AccountAccessPanel from '../../../components/admin/AccountAccessPanel';
import {
  DetailHeader,
  EmptyRecord,
  labelOf,
  RecordCard,
  RecordRows,
  StatusValue,
} from '../../../components/admin/RecordCard';
import { Badge } from '../../../components/ui/badge';
import api from '../../../api/axios';
import { useAuth } from '../../../hooks/useAuth';
import WorkerDetails from '../WorkerDetails/WorkerDetails';

const ROLE_BADGE = {
  admin: 'gray',
  worker: 'brand',
  client: 'success',
  employer: 'warning',
};

const formatWhen = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'd MMM yyyy');
};

const UserDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const auth = useAuth();
  const selfId = auth?.user?.id || auth?.user?._id;
  const isSelf = String(selfId || '') === String(id);

  useEffect(() => {
    document.title = 'Account | Admin';
  }, []);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-user', id],
    queryFn: async () => {
      const response = await api.get(`/admin/users/${id}`);
      return response.data.data;
    },
    staleTime: 60 * 1000,
  });

  const mutation = useMutation({
    mutationFn: async (body) => {
      const response = await api.patch(`/admin/users/${id}`, body);
      return response.data.data;
    },
    onSuccess: (account) => {
      queryClient.setQueryData(['admin-user', id], account);
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
  });

  const account = data;
  const isWorker = account?.role === 'worker';
  const workerCrumbs = [
    { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
    { label: 'All users', onClick: () => navigate('/admin/users') },
    { label: account?.fullName || 'Account' },
  ];

  if (isWorker && account.related?.workerProfile) {
    return (
      <WorkerDetails
        workerId={id}
        breadcrumbItems={workerCrumbs}
        accountPanel={(
          <AccountAccessPanel
            account={account}
            isSelf={isSelf}
            mutation={mutation}
          />
        )}
      />
    );
  }

  return (
    <AdminPage>
      <AdminBreadcrumb items={workerCrumbs} />

      {isLoading && (
        <div role="status" className="grid gap-4 lg:grid-cols-2">
          <p className="sr-only">Loading account</p>
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="h-48 animate-pulse rounded-sm border border-border-default bg-bg-elevated" />
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
          <p className="font-medium">This account could not be opened</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-3 h-10 cursor-pointer rounded-sm bg-bg-error-solid px-3 text-body-sm font-medium text-fg-on-error focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
          >
            Try again
          </button>
        </div>
      )}

      {account && (
        <>
          <DetailHeader
            title={account.fullName || 'Unnamed account'}
            description="One account. The role describes how they use the platform."
            badges={(
              <>
                <Badge variant={ROLE_BADGE[account.role] || 'gray'} size="lg" className="capitalize">
                  {account.role}
                </Badge>
                <Badge variant={account.active ? 'brand' : 'error'} size="lg">
                  {account.active ? 'Active' : 'Deactivated'}
                </Badge>
                <Badge variant={account.isVerified ? 'success' : 'gray'} size="lg">
                  {account.isVerified ? 'Verified' : 'Unverified'}
                </Badge>
                {account.accountLocked ? <Badge variant="error" size="lg">Locked</Badge> : null}
              </>
            )}
          />

          <AccountAccessPanel account={account} isSelf={isSelf} mutation={mutation} />

          {isWorker && !account.related?.workerProfile ? (
            <p className="text-body-sm text-fg-secondary">
              This worker account has no profile record yet.
            </p>
          ) : null}

          <section className="grid gap-4 lg:grid-cols-2">
            {!isWorker ? (
              <RecordCard title="Client profile">
                {account.related?.clientProfile ? (
                  <RecordRows rows={[
                    ['Status', <StatusValue value={account.related.clientProfile.status} />],
                    ['Account type', labelOf(account.related.clientProfile.accountType)],
                    account.related.clientProfile.accountType === 'organization'
                      ? ['Organisation', account.related.clientProfile.organizationName || '—']
                      : ['Client name', account.fullName || [account.firstName, account.lastName].filter(Boolean).join(' ') || '—'],
                    ['NDIS number', account.related.clientProfile.ndisNumber || '—'],
                    ['Suburb', account.related.clientProfile.suburb || '—'],
                    ['State', account.related.clientProfile.state || '—'],
                  ]}
                  />
                ) : (
                  <EmptyRecord>No client profile on this account.</EmptyRecord>
                )}
              </RecordCard>
            ) : null}

            <RecordCard title={`Timesheets (${account.related?.timesheets?.total || 0})`}>
              {account.related?.timesheets?.recent?.length ? (
                <ul className="flex flex-col">
                  {account.related.timesheets.recent.map((row) => (
                    <li
                      key={row.id}
                      className="flex flex-col gap-2 border-t border-border-default py-4 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-body-md text-fg-primary">{row.clientName || '—'}</p>
                        <p className="text-body-sm text-fg-secondary">
                          <span className="tabular-nums">{formatWhen(row.clockIn)}</span>
                          {` · ${labelOf(row.workType)}`}
                          {row.totalHours == null ? '' : ` · ${row.totalHours} h`}
                        </p>
                      </div>
                      <StatusValue value={row.status} />
                    </li>
                  ))}
                  {account.related.timesheets.total > account.related.timesheets.recent.length ? (
                    <li className="border-t border-border-default pt-4 text-body-sm text-fg-secondary">
                      Showing {account.related.timesheets.recent.length} of {account.related.timesheets.total}
                    </li>
                  ) : null}
                </ul>
              ) : (
                <EmptyRecord>No timesheets on this account.</EmptyRecord>
              )}
            </RecordCard>

            <RecordCard title={`References (${account.related?.references?.total || 0})`}>
              {account.related?.references?.recent?.length ? (
                <ul className="flex flex-col">
                  {account.related.references.recent.map((row) => (
                    <li
                      key={row.id}
                      className="flex flex-col gap-2 border-t border-border-default py-4 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-body-md text-fg-primary">{row.name || '—'}</p>
                        <p className="text-body-sm text-fg-secondary">
                          {row.company || '—'}
                          {` · ${row.relationship || '—'}`}
                        </p>
                      </div>
                      <StatusValue value={row.status} />
                    </li>
                  ))}
                  {account.related.references.total > account.related.references.recent.length ? (
                    <li className="border-t border-border-default pt-4 text-body-sm text-fg-secondary">
                      Showing {account.related.references.recent.length} of {account.related.references.total}
                    </li>
                  ) : null}
                </ul>
              ) : (
                <EmptyRecord>No references on this account.</EmptyRecord>
              )}
            </RecordCard>
          </section>
        </>
      )}
    </AdminPage>
  );
};

export default UserDetail;
