import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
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
import { fetchComplianceDocuments } from '../../../api/adminOps';
import { opsQueryDefaults } from '../../../hooks/useOpsQueryDefaults';

const STATUSES = ['Pending', 'Expiring Soon', 'Expired', 'Rejected', 'Verified'];

const DocumentVerificationQueue = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initial = searchParams.get('status') || 'Pending';
  const [status, setStatus] = useState(STATUSES.includes(initial) ? initial : 'Pending');
  const [page, setPage] = useState(Math.max(1, Number(searchParams.get('page')) || 1));
  const [limit, setLimit] = useState(Math.min(100, Number(searchParams.get('limit')) || 25));
  const [search, setSearch] = useState(searchParams.get('q') || '');

  useEffect(() => {
    document.title = 'Document verification | Admin';
  }, []);

  useEffect(() => {
    const next = { status, page: String(page), limit: String(limit) };
    if (search.trim()) next.q = search.trim();
    setSearchParams(next, { replace: true });
  }, [status, page, limit, search, setSearchParams]);

  const docsQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-compliance-documents', status, page, limit],
    queryFn: () => fetchComplianceDocuments({ status, page, limit }),
  });

  const documents = docsQuery.data?.data?.documents || [];
  const meta = docsQuery.data?.meta || {};
  const q = search.trim().toLowerCase();
  const filtered = q
    ? documents.filter(
        (doc) =>
          doc.workerName?.toLowerCase().includes(q) ||
          doc.workerEmail?.toLowerCase().includes(q) ||
          doc.title?.toLowerCase().includes(q),
      )
    : documents;

  return (
    <AdminPage mainClassName="overflow-hidden pb-4" contentClassName="min-h-0 flex-1 gap-4">
      <div className="shrink-0">
        <AdminBreadcrumb
          items={[
            { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
            { label: 'Worker compliance', onClick: () => navigate('/admin/compliance/workers') },
            { label: 'Document verification' },
          ]}
        />
        <header className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-display-xs font-semibold text-fg-primary">Document verification</h1>
            <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
              Cross-worker credential queue. Final verify/reject stays on the worker profile.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="md"
            loading={docsQuery.isFetching}
            onClick={() => docsQuery.refetch()}
          >
            Refresh
          </Button>
        </header>

        <div className="mt-4 flex flex-wrap gap-2">
          {STATUSES.map((tab) => (
            <Button
              key={tab}
              type="button"
              size="md"
              variant={status === tab ? 'primary' : 'secondary'}
              onClick={() => {
                setStatus(tab);
                setPage(1);
              }}
            >
              {tab}
            </Button>
          ))}
        </div>

        <div className="mt-4">
          <label className="block text-body-sm font-medium text-fg-secondary">
            Filter this page
            <input
              className={`${filterFieldClass} mt-1.5 max-w-md`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Worker name, email, or credential"
              aria-label="Filter credentials on this page"
            />
          </label>
        </div>
      </div>

      {docsQuery.isError ? (
        <p className="text-body-sm text-fg-error" role="alert">
          Could not load documents.
        </p>
      ) : null}

      <Table
        aria-label="Document verification queue"
        className="min-w-[720px]"
        containerClassName="min-h-0 flex-1"
        footer={
          <OpsPaginationFooter
            page={meta.page || page}
            totalPages={meta.totalPages || 1}
            total={meta.total}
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
            <TableHead>Worker</TableHead>
            <TableHead>Credential</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Expiry</TableHead>
            <TableHead>Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {docsQuery.isLoading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <TableRow key={i}>
                <TableCell colSpan={5}>
                  <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
                </TableCell>
              </TableRow>
            ))
          ) : filtered.length === 0 ? (
            <TableRow>
              <TableCell colSpan={5}>
                <OpsEmptyState
                  title={`No ${status.toLowerCase()} credentials`}
                  description="Try another status tab, or open a worker profile to upload and verify documents."
                  action={
                    <Button
                      type="button"
                      size="md"
                      variant="secondary"
                      onClick={() => navigate('/admin/compliance/workers')}
                    >
                      Compliance centre
                    </Button>
                  }
                />
              </TableCell>
            </TableRow>
          ) : (
            filtered.map((doc) => (
              <TableRow key={`${doc.kind}-${doc.workerProfileId}-${doc.certificationId}`}>
                <TableCell>
                  <p className="text-body-md font-medium text-fg-primary">{doc.workerName}</p>
                  <p className="text-body-sm text-fg-secondary">{doc.workerEmail || '—'}</p>
                </TableCell>
                <TableCell className="text-body-sm">
                  {doc.title}
                  {doc.kind === 'other' ? (
                    <span className="ml-1 text-fg-tertiary">(other)</span>
                  ) : null}
                </TableCell>
                <TableCell>
                  <Badge
                    size="lg"
                    fill="subtle"
                    variant={
                      doc.verificationStatus === 'Expired'
                        ? 'error'
                        : doc.verificationStatus === 'Expiring Soon'
                          ? 'warning'
                          : doc.verificationStatus === 'Verified'
                            ? 'success'
                            : 'brand'
                    }
                  >
                    {doc.verificationStatus}
                  </Badge>
                </TableCell>
                <TableCell className="tabular-nums text-body-sm">
                  {doc.expiryDate ? new Date(doc.expiryDate).toLocaleDateString() : '—'}
                </TableCell>
                <TableCell>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => navigate(doc.deepLink || `/worker-details/${doc.workerProfileId}`)}
                  >
                    Review
                  </Button>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </AdminPage>
  );
};

export default DocumentVerificationQueue;
