import { useState } from 'react';
import { format } from 'date-fns';
import { Loader2 } from 'lucide-react';
import ClientAnalyticsShell from '../../../components/ClientComponents/ClientAnalytics/ClientAnalyticsShell';
import { StatusBanner } from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives';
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
import { useActivityHistory } from '../../../stores/useClientProfileStore';

const cellRule = 'shadow-[inset_0_-1px_0_var(--border-default)]';

export default function ClientActivity() {
  const [skip, setSkip] = useState(0);
  const limit = 25;
  const { data, isLoading, isError, error, refetch, isFetching } = useActivityHistory({
    limit,
    skip,
  });

  const activities = data?.activities || [];
  const pagination = data?.pagination || { total: 0, hasMore: false };

  return (
    <ClientAnalyticsShell
      title="Activity"
      description="Field-level changes on your client profile — updates, status changes, and deletes."
    >
      {isError ? (
        <StatusBanner variant="error" title="Activity could not be loaded">
          <p className="text-body-sm text-fg-secondary">
            {error?.message || 'Try again later.'}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="mt-3 cursor-pointer"
            onClick={() => refetch()}
          >
            Retry
          </Button>
        </StatusBanner>
      ) : (
        <div className="min-h-[28rem]">
          <Table
            aria-label="Activity history"
            aria-busy={isFetching}
            className="min-w-[48rem]"
            containerClassName="min-h-[28rem]"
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
                <TableHead>Field</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Change</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={4} className={cellRule}>
                    <span className="inline-flex items-center gap-2 text-body-sm text-fg-secondary">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      Loading…
                    </span>
                  </TableCell>
                </TableRow>
              ) : activities.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className={cellRule}>
                    <p className="text-body-sm text-fg-secondary">No activity recorded yet.</p>
                  </TableCell>
                </TableRow>
              ) : (
                activities.map((row, index) => (
                  <TableRow key={`${row.field}-${row.changedAt}-${index}`}>
                    <TableCell className={`${cellRule} tabular-nums text-body-sm`}>
                      {row.changedAt
                        ? format(new Date(row.changedAt), 'd MMM yyyy · HH:mm')
                        : '—'}
                    </TableCell>
                    <TableCell className={cellRule}>
                      <code className="text-body-sm text-fg-primary">{row.field || '—'}</code>
                    </TableCell>
                    <TableCell className={cellRule}>
                      <Badge variant="gray" size="lg">
                        {String(row.changeType || 'update').replace(/_/g, ' ')}
                      </Badge>
                    </TableCell>
                    <TableCell className={cellRule}>
                      <span className="text-body-sm text-fg-secondary">
                        {String(row.oldValue ?? '—')} → {String(row.newValue ?? '—')}
                      </span>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </ClientAnalyticsShell>
  );
}
