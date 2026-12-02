import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { filterSelectClass } from '../../../components/admin/RecordCard';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import { fetchPlatformAudit } from '../../../api/adminOps';
import { opsQueryDefaults } from '../../../hooks/useOpsQueryDefaults';

const DOMAINS = ['', 'settings', 'compliance', 'incident', 'consent', 'retention', 'matching', 'system'];

const PlatformAudit = () => {
  const navigate = useNavigate();
  const [domain, setDomain] = useState('');

  useEffect(() => {
    document.title = 'Platform audit | Admin';
  }, []);

  const listQuery = useQuery({
    ...opsQueryDefaults,
    queryKey: ['admin-platform-audit', domain],
    queryFn: () => fetchPlatformAudit({ domain: domain || undefined, limit: 50 }),
  });

  const items = listQuery.data?.data?.items || [];

  return (
    <AdminPage>
      <AdminBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
          { label: 'Platform audit' },
        ]}
      />
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-display-xs font-semibold text-fg-primary">Platform audit</h1>
          <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
            Governance events across settings, requirements, consent, and incidents.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="md"
          loading={listQuery.isFetching}
          onClick={() => listQuery.refetch()}
        >
          Refresh
        </Button>
      </header>

      <div className="mb-4">
        <label className="text-body-sm text-fg-secondary">
          Domain
          <select
            className={`${filterSelectClass} ml-2`}
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            aria-label="Filter audit by domain"
          >
            {DOMAINS.map((d) => (
              <option key={d || 'all'} value={d}>
                {d || 'All domains'}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Table aria-label="Platform audit log" containerClassName="min-h-0 flex-1">
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Domain</TableHead>
            <TableHead>Action</TableHead>
            <TableHead>Actor</TableHead>
            <TableHead>Description</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {listQuery.isLoading ? (
            <TableRow>
              <TableCell colSpan={5}>Loading…</TableCell>
            </TableRow>
          ) : items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={5}>No audit events yet.</TableCell>
            </TableRow>
          ) : (
            items.map((item) => (
              <TableRow key={item._id}>
                <TableCell className="tabular-nums text-body-sm">
                  {item.createdAt ? new Date(item.createdAt).toLocaleString() : '—'}
                </TableCell>
                <TableCell>
                  <Badge size="lg" fill="subtle" variant="gray">
                    {item.domain}
                  </Badge>
                </TableCell>
                <TableCell className="text-body-sm">{item.action}</TableCell>
                <TableCell className="text-body-sm">
                  {[item.actorId?.firstName, item.actorId?.lastName]
                    .filter(Boolean)
                    .join(' ') || item.actorId?.email || '—'}
                </TableCell>
                <TableCell className="text-body-sm text-fg-secondary">
                  {item.description || `${item.entityType}`}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </AdminPage>
  );
};

export default PlatformAudit;
