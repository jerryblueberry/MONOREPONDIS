import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ChevronDown, ChevronLeft, ChevronRight, Download, Eye, Home, ListFilter, Search, Trash2 } from 'lucide-react';
import WorkerNavbar from '../../../components/Navbar/WorkerNavbar';
import AdminSidebar from '../../../components/adminSidebar/AdminSidebar';
import { StatusValue, filterSelectClass } from '../../../components/admin/RecordCard';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { FormDialog } from '../../../components/ui/dialog';
import { Input } from '../../../components/ui/input/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '../../../components/ui/table';
import { useClients, useDeleteClient, useExportClients } from '../../../hooks/useClients';
import { getClientDisplayName } from '../../../utils/clientDisplayName';

const cellRule = 'shadow-[inset_0_-1px_0_var(--border-default)]';

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'unverified', label: 'Unverified' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'verified', label: 'Verified' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'active', label: 'Active' }
];

const formatWhen = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'd MMM yyyy');
};

const locationOf = (client) => {
  const suburb = client?.address?.suburb;
  const state = client?.address?.state;
  if (suburb && state) return `${suburb}, ${state}`;
  return suburb || state || '—';
};

const errorMessage = (error) =>
  error?.response?.data?.error?.message ||
  error?.response?.data?.message ||
  'Client profiles could not be loaded.';

const ViewAllClients = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const searchFromUrl = params.get('search') || '';
  const [searchInput, setSearchInput] = useState(searchFromUrl);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [showFiltersPanel, setShowFiltersPanel] = useState(() =>
    Boolean(
      params.get('status') ||
      params.get('accountType') ||
      params.get('search') ||
      (params.get('sort') && params.get('sort') !== 'newest')
    )
  );

  useEffect(() => {
    setSearchInput(searchFromUrl);
  }, [searchFromUrl]);

  useEffect(() => {
    document.title = 'All clients | Admin';
  }, []);

  useEffect(() => {
    const handle = setTimeout(() => {
      if (searchInput === searchFromUrl) return;
      const next = new URLSearchParams(params);
      if (searchInput.trim()) next.set('search', searchInput.trim());
      else next.delete('search');
      next.delete('page');
      setParams(next);
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput, searchFromUrl, params, setParams]);

  const query = {
    page: params.get('page') || '1',
    limit: params.get('limit') || '20',
    sort: params.get('sort') || 'newest',
    search: searchFromUrl || undefined,
    status: params.get('status') || undefined,
    accountType: params.get('accountType') || undefined
  };

  const { data, isLoading, isFetching, error, refetch } = useClients(query);
  const deleteClientMutation = useDeleteClient();
  const exportClientsMutation = useExportClients();

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (!value) next.delete(key);
    else next.set(key, value);
    next.delete('page');
    setParams(next);
  };

  const goToPage = (page) => {
    const next = new URLSearchParams(params);
    if (page <= 1) next.delete('page');
    else next.set('page', String(page));
    setParams(next);
  };

  const clearFilters = () => {
    const next = new URLSearchParams();
    const limit = params.get('limit');
    if (limit && limit !== '20') next.set('limit', limit);
    setSearchInput('');
    setParams(next);
  };

  const clients = data?.data || [];
  const meta = data?.meta;
  const activeFiltersCount = [
    searchFromUrl,
    params.get('status'),
    params.get('accountType'),
    params.get('sort') && params.get('sort') !== 'newest' ? params.get('sort') : ''
  ].filter(Boolean).length;
  const hasActiveFilters = activeFiltersCount > 0;

  const handleExport = () => {
    exportClientsMutation.mutate({
      ...query,
      page: undefined,
      limit: undefined
    });
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget?._id) return;
    await deleteClientMutation.mutateAsync(deleteTarget._id);
    setDeleteTarget(null);
  };

  return (
    <>
      <WorkerNavbar />
      <div className="min-h-screen bg-bg-secondary">
        <AdminSidebar navigate={navigate} />

        <main className="ml-[72px] flex h-dvh w-[calc(100%-72px)] flex-col overflow-hidden px-4 pb-4 pt-[108px] transition-[margin,width] duration-200 ease-out min-[769px]:pt-[94px] min-[900px]:ml-[var(--admin-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--admin-sidebar-width,280px))]">
          <div className="flex min-h-0 w-full flex-1 flex-col">
            <div className="max-h-[45dvh] shrink-0 overflow-y-auto min-[900px]:max-h-none">
              <nav aria-label="breadcrumb" className="mb-6">
                <ol className="flex flex-wrap items-center gap-2 text-body-sm text-fg-secondary">
                  <li>
                    <button
                      type="button"
                      onClick={() => navigate('/admin-dashboard')}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-sm hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                    >
                      <Home className="h-4 w-4" aria-hidden="true" />
                      Dashboard
                    </button>
                  </li>
                  <li aria-hidden="true" className="text-fg-tertiary">/</li>
                  <li className="font-medium text-fg-primary">All clients</li>
                </ol>
              </nav>

              <header className="mb-4 flex flex-col gap-4 sm:mb-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <h1 className="text-display-xs font-semibold text-fg-primary">All clients</h1>
                  <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary sm:mt-2">
                    View, filter, and manage client profiles. Search by name, organisation, NDIS number, or suburb.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    className="cursor-pointer"
                    aria-expanded={showFiltersPanel}
                    aria-controls="client-filters"
                    onClick={() => setShowFiltersPanel((prev) => !prev)}
                  >
                    <ListFilter className="h-4 w-4" aria-hidden="true" />
                    {showFiltersPanel ? 'Hide filters' : 'Show filters'}
                    {activeFiltersCount > 0 ? (
                      <Badge variant="brand" size="lg" className="ml-0.5 tabular-nums">
                        {activeFiltersCount}
                      </Badge>
                    ) : null}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    className="cursor-pointer"
                    leadingIcon={<Download aria-hidden="true" />}
                    onClick={handleExport}
                    disabled={exportClientsMutation.isPending || isLoading}
                  >
                    {exportClientsMutation.isPending ? 'Exporting…' : 'Export'}
                  </Button>
                </div>
              </header>

              <div className="mb-4 flex flex-col gap-3 sm:mb-5 sm:gap-4">
                <p className="text-body-sm tabular-nums text-fg-secondary" aria-live="polite">
                  {isLoading
                    ? 'Loading clients…'
                    : meta
                      ? `${meta.total} client${meta.total === 1 ? '' : 's'}`
                      : ' '}
                  {isFetching && !isLoading ? ' · updating' : ''}
                </p>

                {showFiltersPanel ? (
                  <section
                    id="client-filters"
                    className="rounded-sm border border-border-default bg-bg-elevated p-3 sm:p-4"
                    aria-label="Client filters"
                  >
                    <div className="mb-3 flex items-center justify-between gap-3 sm:mb-4">
                      <div className="flex min-w-0 items-center gap-2">
                        <ListFilter className="h-4 w-4 shrink-0 text-fg-secondary" aria-hidden="true" />
                        <p className="text-body-md font-semibold text-fg-primary">Filters</p>
                        {activeFiltersCount > 0 ? (
                          <Badge variant="brand" size="lg" className="tabular-nums">
                            {activeFiltersCount} active
                          </Badge>
                        ) : null}
                      </div>
                      <Button
                        type="button"
                        variant="tertiary"
                        size="sm"
                        className="cursor-pointer shrink-0"
                        onClick={() => setShowFiltersPanel(false)}
                      >
                        Hide
                      </Button>
                    </div>

                    <form
                      className="flex flex-wrap items-end gap-3"
                      onSubmit={(event) => event.preventDefault()}
                    >
                      <label className="min-w-[14rem] flex-1 basis-[16rem]">
                        <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Search</span>
                        <Input
                          size="md"
                          value={searchInput}
                          onChange={(event) => setSearchInput(event.target.value)}
                          placeholder="Name, organisation, NDIS, or suburb"
                          leadingIcon={<Search aria-hidden="true" />}
                          className="bg-bg-secondary focus-within:bg-bg-primary"
                        />
                      </label>
                      <div className="min-w-[10rem] flex-1 basis-[10rem] sm:max-w-[12rem]">
                        <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Status</span>
                        <FilterSelect
                          label="Status"
                          value={params.get('status') || ''}
                          onChange={(value) => setFilter('status', value)}
                        >
                          <option value="">All statuses</option>
                          {STATUS_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </FilterSelect>
                      </div>
                      <div className="min-w-[10rem] flex-1 basis-[10rem] sm:max-w-[12rem]">
                        <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Account type</span>
                        <FilterSelect
                          label="Account type"
                          value={params.get('accountType') || ''}
                          onChange={(value) => setFilter('accountType', value)}
                        >
                          <option value="">All account types</option>
                          <option value="individual">Individual</option>
                          <option value="organization">Organisation</option>
                        </FilterSelect>
                      </div>
                      <div className="min-w-[10rem] flex-1 basis-[10rem] sm:max-w-[12rem]">
                        <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Sort</span>
                        <FilterSelect
                          label="Sort"
                          value={params.get('sort') || 'newest'}
                          onChange={(value) => setFilter('sort', value === 'newest' ? '' : value)}
                        >
                          <option value="newest">Newest first</option>
                          <option value="oldest">Oldest first</option>
                          <option value="updated">Recently updated</option>
                          <option value="status">Status</option>
                          <option value="organization">Organisation name</option>
                          <option value="suburb">Suburb</option>
                        </FilterSelect>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        className="h-10 cursor-pointer shrink-0"
                        onClick={clearFilters}
                        disabled={!hasActiveFilters}
                      >
                        Reset filters
                      </Button>
                    </form>
                  </section>
                ) : null}
              </div>
            </div>

            {error ? (
              <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
                <p className="font-medium">Clients could not be loaded</p>
                <p className="mt-1 text-body-sm">{errorMessage(error)}</p>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  destructive
                  className="mt-3 cursor-pointer"
                  onClick={() => refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : (
              <Table
                aria-label="Client profiles"
                aria-busy={isFetching}
                className="min-w-[72rem]"
                containerClassName="min-h-0 flex-1"
                footer={
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                    <label className="relative flex items-center gap-3 text-body-sm text-fg-secondary">
                      Rows
                      <span className="relative">
                        <select
                          className={`${filterSelectClass} min-w-[5.5rem]`}
                          value={params.get('limit') || '20'}
                          onChange={(event) => setFilter('limit', event.target.value === '20' ? '' : event.target.value)}
                        >
                          <option value="10">10</option>
                          <option value="20">20</option>
                          <option value="50">50</option>
                          <option value="100">100</option>
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
                      </span>
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                        onClick={() => goToPage((meta?.page || 1) - 1)}
                        disabled={!meta?.hasPrevPage}
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        Previous
                      </button>
                      <span className="min-w-24 text-center text-body-sm tabular-nums text-fg-secondary">
                        Page {meta?.page || 1} of {meta?.totalPages || 1}
                      </span>
                      <button
                        type="button"
                        className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                        onClick={() => goToPage((meta?.page || 1) + 1)}
                        disabled={!meta?.hasNextPage}
                      >
                        Next
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                }
              >
                <TableHeader>
                  <TableRow>
                    {['Client', 'Email', 'NDIS number', 'Type', 'Location', 'Status', 'Completeness', 'Created', 'Actions'].map((heading) => (
                      <TableHead
                        key={heading}
                        className={heading === 'Actions' ? 'w-[1%] whitespace-nowrap text-left' : undefined}
                      >
                        {heading}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody className="[&>tr:last-child>td]:shadow-none">
                  {isLoading &&
                    Array.from({ length: 6 }).map((_, index) => (
                      <TableRow key={index}>
                        <TableCell colSpan={9} className={cellRule}>
                          <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
                        </TableCell>
                      </TableRow>
                    ))}

                  {!isLoading && clients.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={9} className={`h-32 text-center text-fg-secondary ${cellRule}`}>
                        No clients match these filters.
                      </TableCell>
                    </TableRow>
                  )}

                  {!isLoading &&
                    clients.map((client) => {
                      const name = getClientDisplayName(client);
                      const completeness = client.profileCompleteness?.percentage || 0;
                      const email = client.user?.email || '—';
                      return (
                        <TableRow key={client._id}>
                          <TableCell className={cellRule}>
                            <button
                              type="button"
                              className="cursor-pointer text-left font-medium text-fg-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                              onClick={() => navigate(`/admin/clients/${client._id}`)}
                            >
                              {name}
                            </button>
                          </TableCell>
                          <TableCell className={`${cellRule} text-body-sm`}>{email}</TableCell>
                          <TableCell className={`${cellRule} tabular-nums text-body-sm`}>{client.ndisNumber || '—'}</TableCell>
                          <TableCell className={cellRule}>
                            <Badge variant="gray" size="lg">
                              {client.accountType === 'organization' ? 'Organisation' : 'Individual'}
                            </Badge>
                          </TableCell>
                          <TableCell className={`${cellRule} text-body-sm`}>{locationOf(client)}</TableCell>
                          <TableCell className={cellRule}>
                            <div className="flex flex-col items-start gap-1.5">
                              <StatusValue value={client.status} />
                              {client.readiness ? (
                                <Badge
                                  size="lg"
                                  fill="subtle"
                                  variant={client.readiness.readyForMatching ? 'success' : 'warning'}
                                >
                                  {client.readiness.readyForMatching ? 'Match-ready' : 'Not match-ready'}
                                </Badge>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell className={cellRule}>
                            <div className="flex min-w-[7rem] items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-bg-tertiary">
                                <div
                                  className={`h-full ${completeness >= 80 ? 'bg-bg-success-solid' : 'bg-bg-warning-solid'}`}
                                  style={{ width: `${Math.min(completeness, 100)}%` }}
                                />
                              </div>
                              <span className="tabular-nums text-body-sm text-fg-secondary">{completeness}%</span>
                            </div>
                          </TableCell>
                          <TableCell className={`${cellRule} tabular-nums text-body-sm`}>{formatWhen(client.createdAt)}</TableCell>
                          <TableCell className={`${cellRule} w-[1%] whitespace-nowrap text-left`}>
                            <div className="-ml-3 flex items-center justify-start gap-0.5">
                              <ActionIcon
                                label="View"
                                onClick={() => navigate(`/admin/clients/${client._id}`)}
                                className="text-fg-brand hover:bg-bg-brand-subtle"
                              >
                                <Eye className="h-4 w-4" aria-hidden="true" />
                              </ActionIcon>
                              <ActionIcon
                                label="Delete"
                                onClick={() => setDeleteTarget(client)}
                                className="text-fg-error hover:bg-bg-error-subtle"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </ActionIcon>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                </TableBody>
              </Table>
            )}
          </div>
        </main>
      </div>

      <FormDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleteClientMutation.isPending) setDeleteTarget(null);
        }}
        title="Delete client"
        description="This soft-deletes the profile and deactivates the linked account."
        onClose={() => {
          if (!deleteClientMutation.isPending) setDeleteTarget(null);
        }}
        closeDisabled={deleteClientMutation.isPending}
        footer={(
          <div className="flex w-full flex-col gap-3 sm:ml-auto sm:w-auto sm:flex-row">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="cursor-pointer"
              disabled={deleteClientMutation.isPending}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              destructive
              className="cursor-pointer"
              loading={deleteClientMutation.isPending}
              onClick={handleDeleteConfirm}
            >
              Delete client
            </Button>
          </div>
        )}
      >
        <p className="text-body-sm text-fg-primary">
          Delete{' '}
          <span className="font-medium">
            {deleteTarget ? getClientDisplayName(deleteTarget) : 'this client'}
          </span>
          ?
        </p>
      </FormDialog>
    </>
  );
};

function ActionIcon({ label, onClick, disabled, className, children }) {
  const buttonRef = useRef(null);
  const [tip, setTip] = useState(null);

  const show = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    setTip({ top: rect.top, left: rect.left + rect.width / 2 });
  };

  useEffect(() => {
    if (!tip) return undefined;
    const hide = () => setTip(null);
    window.addEventListener('scroll', hide, true);
    return () => window.removeEventListener('scroll', hide, true);
  }, [tip]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        onMouseEnter={show}
        onMouseLeave={() => setTip(null)}
        onFocus={show}
        onBlur={() => setTip(null)}
        className={`inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled ${className}`}
      >
        {children}
      </button>
      {tip
        ? createPortal(
            <span
              role="tooltip"
              style={{ top: tip.top - 8, left: tip.left }}
              className="pointer-events-none fixed z-[1100] -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-xs bg-fg-primary px-2 py-1 text-body-sm text-bg-primary"
            >
              {label}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}

const FilterSelect = ({ label, value, onChange, children }) => (
  <label className="relative block">
    <span className="sr-only">{label}</span>
    <select className={filterSelectClass} value={value} onChange={(event) => onChange(event.target.value)}>
      {children}
    </select>
    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
  </label>
);

export default ViewAllClients;
