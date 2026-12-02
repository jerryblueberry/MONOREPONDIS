import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import OpsEmptyState from '../../../components/admin/OpsEmptyState';
import OpsPaginationFooter from '../../../components/admin/OpsPaginationFooter';
import { filterFieldClass } from '../../../components/admin/RecordCard';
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
import {
  fetchDocumentExpiryList,
  fetchDocumentExpiryOverview,
  remindDocumentExpiry,
} from '../../../api/adminOps';
import { opsQueryDefaults } from '../../../hooks/useOpsQueryDefaults';

const EXPIRY_FILTERS = [
  { value: '', label: 'All expiry' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'EXPIRING_URGENT', label: 'Urgent (≤7d)' },
  { value: 'EXPIRING_SOON', label: 'Expiring soon' },
  { value: 'VALID', label: 'Valid' },
  { value: 'DATE_REQUIRED', label: 'Date required' },
  { value: 'NO_EXPIRY', label: 'No expiry' },
];

function daysLabel(days) {
  if (days == null) return '—';
  if (days < 0) return `${Math.abs(days)}d overdue`;
  return `${days}d`;
}

function statusBadge(status) {
  if (status === 'EXPIRED') return <Badge variant="error">Expired</Badge>;
  if (status === 'EXPIRING_URGENT') return <Badge variant="warning">Urgent</Badge>;
  if (status === 'EXPIRING_SOON') return <Badge variant="warning">Upcoming</Badge>;
  if (status === 'DATE_REQUIRED') return <Badge variant="gray">Date required</Badge>;
  if (status === 'NO_EXPIRY') return <Badge variant="gray">No expiry</Badge>;
  return <Badge variant="success">Valid</Badge>;
}

const DocumentExpiryCentre = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [expiryStatus, setExpiryStatus] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [search, setSearch] = useState('');

  useEffect(() => {
    document.title = 'Document expiry | Admin';
  }, []);

  const overviewQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-document-expiry-overview'],
    queryFn: fetchDocumentExpiryOverview,
  });

  const listQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-document-expiry-list', expiryStatus, page, limit, search],
    queryFn: () =>
      fetchDocumentExpiryList({
        expiryStatus: expiryStatus || undefined,
        page,
        limit,
        q: search.trim() || undefined,
      }),
  });

  const remindMutation = useMutation({
    mutationFn: ({ profileId, certId, certPath }) =>
      remindDocumentExpiry(profileId, certId, { certPath }),
    onSuccess: () => {
      toast.success('Reminder queued');
      queryClient.invalidateQueries({ queryKey: ['admin-document-expiry-list'] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Could not send reminder');
    },
  });

  const overview = overviewQuery.data?.data || {};
  const documents = listQuery.data?.data?.documents || [];
  const meta = listQuery.data?.meta || {};
  const total = meta.total ?? documents.length;
  const totalPages = meta.totalPages || Math.max(1, Math.ceil(total / limit) || 1);

  const cards = [
    { label: 'Active documents', value: overview.totalActive },
    { label: 'Within 90 days', value: overview.expiring90 },
    { label: 'Within 30 days', value: overview.expiring30 },
    { label: 'Expired', value: overview.expired },
    { label: 'Pending verification', value: overview.pendingVerification },
    { label: 'Failed notifications', value: overview.notificationsFailed },
  ];

  return (
    <AdminPage mainClassName="overflow-hidden pb-4" contentClassName="min-h-0 flex-1 gap-4">
      <div className="shrink-0">
        <AdminBreadcrumb
          items={[
            { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
            { label: 'Worker compliance', onClick: () => navigate('/admin/compliance/workers') },
            { label: 'Document expiry' },
          ]}
        />
        <header className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-display-xs font-semibold text-fg-primary">Document expiry</h1>
            <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
              Track credential validity, upcoming milestones, and reminder delivery. Verify/reject
              still happens on the worker profile.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => navigate('/admin/compliance/documents')}
            >
              Verification queue
            </Button>
            {(overview.notificationsFailed || 0) > 0 ? (
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => toast(`Failed deliveries: ${overview.notificationsFailed}`)}
              >
                Failed mail ({overview.notificationsFailed})
              </Button>
            ) : null}
            <Button
              type="button"
              variant="secondary"
              size="md"
              loading={listQuery.isFetching}
              onClick={() => {
                overviewQuery.refetch();
                listQuery.refetch();
              }}
            >
              Refresh
            </Button>
          </div>
        </header>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {cards.map((card) => (
            <div
              key={card.label}
              className="rounded-sm border border-border-default bg-bg-secondary/40 px-3 py-3"
            >
              <p className="text-body-xs text-fg-secondary">{card.label}</p>
              <p className="mt-1 text-display-xs font-semibold text-fg-primary">
                {card.value ?? '—'}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <input
            className={filterFieldClass}
            placeholder="Search worker or document"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <select
            className={filterFieldClass}
            value={expiryStatus}
            onChange={(e) => {
              setExpiryStatus(e.target.value);
              setPage(1);
            }}
          >
            {EXPIRY_FILTERS.map((opt) => (
              <option key={opt.value || 'all'} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-sm border border-border-default">
        {listQuery.isLoading ? (
          <p className="p-6 text-body-sm text-fg-secondary">Loading documents…</p>
        ) : documents.length === 0 ? (
          <OpsEmptyState
            title="No documents in this view"
            description="Adjust filters or wait for the daily expiry job to recalculate statuses."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Worker</TableHead>
                <TableHead>Document</TableHead>
                <TableHead>Expiry</TableHead>
                <TableHead>Remaining</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Verification</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {documents.map((doc) => (
                <TableRow key={`${doc.profileId}-${doc.certId}`}>
                  <TableCell>
                    <div>
                      <p className="font-medium text-fg-primary">{doc.workerName}</p>
                      <p className="text-body-xs text-fg-secondary">{doc.workerEmail}</p>
                    </div>
                  </TableCell>
                  <TableCell>{doc.title}</TableCell>
                  <TableCell>
                    {doc.expiryDate
                      ? new Date(doc.expiryDate).toLocaleDateString('en-AU')
                      : '—'}
                  </TableCell>
                  <TableCell>{daysLabel(doc.daysRemaining)}</TableCell>
                  <TableCell>{statusBadge(doc.expiryStatus)}</TableCell>
                  <TableCell>
                    <Badge variant="gray" fill="outline">
                      {doc.verificationStatus || '—'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          navigate(`/worker-details/${doc.workerUserId || doc.profileId}`)
                        }
                      >
                        Profile
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        loading={remindMutation.isPending}
                        onClick={() =>
                          remindMutation.mutate({
                            profileId: doc.profileId,
                            certId: doc.certId,
                            certPath: doc.certPath,
                          })
                        }
                      >
                        Remind
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <OpsPaginationFooter
        page={page}
        totalPages={totalPages}
        limit={limit}
        total={total}
        onPageChange={setPage}
        onLimitChange={(next) => {
          setLimit(next);
          setPage(1);
        }}
      />
    </AdminPage>
  );
};

export default DocumentExpiryCentre;
