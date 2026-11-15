import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { Loader2 } from 'lucide-react';
import ClientPage from '../../../components/ClientComponents/ClientPage';
import ClientBreadcrumb from '../../../components/ClientComponents/ClientBreadcrumb';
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
import { useAuditLog } from '../../../stores/useClientProfileStore';

const cellRule = 'shadow-[inset_0_-1px_0_var(--border-default)]';

export default function ClientAuditLog() {
  const navigate = useNavigate();
  const [skip, setSkip] = useState(0);
  const limit = 25;
  const { data, isLoading, isError, error, refetch, isFetching } = useAuditLog({ limit, skip });

  const logs = data?.auditLogs || [];
  const pagination = data?.pagination || { total: 0, hasMore: false };

  useEffect(() => {
    document.title = 'Audit log | Client';
  }, []);

  return (
    <ClientPage mainClassName="overflow-hidden pb-4" contentClassName="min-h-0 flex-1 gap-0">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shrink-0">
          <ClientBreadcrumb
            items={[
              { label: 'Dashboard', onClick: () => navigate('/client-dashboard') },
              { label: 'Analytics' },
              { label: 'Audit log' },
            ]}
          />
          <header className="mt-6 mb-4">
            <h1 className="text-display-xs font-semibold text-fg-primary">Audit log</h1>
            <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
              Who changed what on your profile — for compliance reviews and support tickets.
            </p>
          </header>
        </div>

        {isError ? (
          <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
            <p className="font-medium">Audit log could not be loaded</p>
            <p className="mt-1 text-body-sm">{error?.message || 'Try again'}</p>
            <Button type="button" variant="primary" size="md" className="mt-3 cursor-pointer" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <Table
            aria-label="Audit log"
            aria-busy={isFetching}
            className="min-w-[52rem]"
            containerClassName="min-h-0 flex-1"
            footer={(
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <p className="text-body-sm tabular-nums text-fg-secondary">
                  {pagination.total} event{pagination.total === 1 ? '' : 's'}
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="cursor-pointer"
                    disabled={skip === 0}
                    onClick={() => setSkip((s) => Math.max(0, s - limit))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="cursor-pointer"
                    disabled={!pagination.hasMore}
                    onClick={() => setSkip((s) => s + limit)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          >
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Who</TableHead>
                <TableHead>Field</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={5} className={cellRule}>
                    <span className="inline-flex items-center gap-2 text-body-sm text-fg-secondary">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      Loading…
                    </span>
                  </TableCell>
                </TableRow>
              ) : logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className={cellRule}>
                    <p className="text-body-sm text-fg-secondary">No audit events yet.</p>
                  </TableCell>
                </TableRow>
              ) : (
                logs.map((row, index) => (
                  <TableRow key={`${row._id || row.field}-${index}`}>
                    <TableCell className={`${cellRule} tabular-nums text-body-sm`}>
                      {row.changedAt ? format(new Date(row.changedAt), 'd MMM yyyy · HH:mm') : '—'}
                    </TableCell>
                    <TableCell className={cellRule}>
                      <p className="text-body-md text-fg-primary">
                        {row.changedBy?.name || row.changedBy?.email || '—'}
                      </p>
                      {row.changedBy?.email ? (
                        <p className="text-body-sm text-fg-secondary">{row.changedBy.email}</p>
                      ) : null}
                    </TableCell>
                    <TableCell className={cellRule}>
                      <code className="text-body-sm">{row.field || '—'}</code>
                    </TableCell>
                    <TableCell className={cellRule}>
                      <Badge variant="gray" size="lg">
                        {String(row.changeType || 'update').replace(/_/g, ' ')}
                      </Badge>
                    </TableCell>
                    <TableCell className={`${cellRule} text-body-sm text-fg-secondary`}>
                      {row.reason || '—'}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}
      </div>
    </ClientPage>
  );
}
