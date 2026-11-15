import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { Download, Loader2, Search } from 'lucide-react';
import ClientPage from '../../../components/ClientComponents/ClientPage';
import ClientBreadcrumb from '../../../components/ClientComponents/ClientBreadcrumb';
import { filterSelectClass } from '../../../components/admin/RecordCard';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { Input } from '../../../components/ui/input/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import { useInvoices } from '../../../stores/useClientProfileStore';

const cellRule = 'shadow-[inset_0_-1px_0_var(--border-default)]';

const INVOICE_STATUSES = [
  { value: '', label: 'All statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'sent', label: 'Sent' },
  { value: 'viewed', label: 'Viewed' },
  { value: 'paid', label: 'Paid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'refunded', label: 'Refunded' },
];

const statusVariant = (status) => {
  const key = String(status || '').toLowerCase();
  if (key === 'paid' || key === 'completed') return 'success';
  if (key === 'overdue' || key === 'failed' || key === 'cancelled') return 'error';
  if (key === 'sent' || key === 'viewed' || key === 'pending') return 'warning';
  return 'gray';
};

/**
 * Client invoices list — Paubha table (no MUI).
 */
const Invoices = () => {
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [searchDebounced, setSearchDebounced] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    document.title = 'Invoices | Client';
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setSearchDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const params = useMemo(
    () => ({
      status: status || undefined,
      search: searchDebounced || undefined,
      page,
      limit: 20,
    }),
    [status, searchDebounced, page],
  );

  const { invoices, pagination, isLoading, isError, error, refetch, download, isDownloading } =
    useInvoices(params);

  const totalPages = Math.max(1, Math.ceil((pagination?.total || 0) / (pagination?.limit || 20)));

  return (
    <ClientPage mainClassName="overflow-hidden pb-4" contentClassName="min-h-0 flex-1 gap-0">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shrink-0">
          <ClientBreadcrumb
            items={[
              { label: 'Dashboard', onClick: () => navigate('/client-dashboard') },
              { label: 'Billing', onClick: () => navigate('/client/billing/preferences') },
              { label: 'Invoices' },
            ]}
          />
          <header className="mt-6 mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-display-xs font-semibold text-fg-primary">Invoices</h1>
              <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
                Platform billing history. Download PDFs when available.
              </p>
            </div>
            <Button type="button" variant="secondary" size="md" className="cursor-pointer" onClick={() => refetch()}>
              Refresh
            </Button>
          </header>

          <div className="mb-4 flex flex-wrap items-end gap-3">
            <label className="min-w-[14rem] flex-1">
              <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Search</span>
              <Input
                size="md"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Invoice number"
                leadingIcon={<Search aria-hidden />}
                className="bg-bg-secondary focus-within:bg-bg-primary"
              />
            </label>
            <label className="min-w-[10rem]">
              <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Status</span>
              <select
                className={filterSelectClass}
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
              >
                {INVOICE_STATUSES.map((option) => (
                  <option key={option.value || 'all'} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {isError ? (
          <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
            <p className="font-medium">Invoices could not be loaded</p>
            <p className="mt-1 text-body-sm">{error?.message}</p>
          </div>
        ) : (
          <Table
            aria-label="Invoices"
            className="min-w-[48rem]"
            containerClassName="min-h-0 flex-1"
            footer={(
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <p className="text-body-sm tabular-nums text-fg-secondary">
                  {pagination?.total || 0} invoice{(pagination?.total || 0) === 1 ? '' : 's'}
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="cursor-pointer"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <span className="self-center text-body-sm tabular-nums text-fg-secondary">
                    {page} / {totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="cursor-pointer"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          >
            <TableHeader>
              <TableRow>
                <TableHead>Invoice</TableHead>
                <TableHead>Issued</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead className="w-28">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className={cellRule}>
                    <span className="inline-flex items-center gap-2 text-body-sm text-fg-secondary">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      Loading…
                    </span>
                  </TableCell>
                </TableRow>
              ) : invoices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className={cellRule}>
                    <p className="text-body-sm text-fg-secondary">No invoices yet.</p>
                  </TableCell>
                </TableRow>
              ) : (
                invoices.map((invoice) => (
                  <TableRow key={invoice._id}>
                    <TableCell className={cellRule}>
                      <p className="text-body-md text-fg-primary">
                        {invoice.invoiceNumber || invoice._id}
                      </p>
                    </TableCell>
                    <TableCell className={`${cellRule} tabular-nums text-body-sm`}>
                      {invoice.issueDate || invoice.createdAt
                        ? format(new Date(invoice.issueDate || invoice.createdAt), 'd MMM yyyy')
                        : '—'}
                    </TableCell>
                    <TableCell className={cellRule}>
                      <Badge variant={statusVariant(invoice.status)} size="lg" className="capitalize">
                        {invoice.status || '—'}
                      </Badge>
                    </TableCell>
                    <TableCell className={`${cellRule} tabular-nums`}>
                      {invoice.total != null ? `$${Number(invoice.total).toFixed(2)}` : '—'}
                    </TableCell>
                    <TableCell className={`${cellRule} tabular-nums`}>
                      {invoice.balance != null ? `$${Number(invoice.balance).toFixed(2)}` : '—'}
                    </TableCell>
                    <TableCell className={cellRule}>
                      <Button
                        type="button"
                        variant="tertiary"
                        size="sm"
                        className="cursor-pointer"
                        disabled={isDownloading}
                        onClick={() => download(invoice._id)}
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden />
                        PDF
                      </Button>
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
};

export default Invoices;
