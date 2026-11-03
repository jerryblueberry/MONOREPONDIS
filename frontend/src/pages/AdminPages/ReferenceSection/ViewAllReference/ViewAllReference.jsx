import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Home,
  ListFilter,
  Mail,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import WorkerNavbar from '../../../../components/Navbar/WorkerNavbar';
import AdminSidebar from '../../../../components/adminSidebar/AdminSidebar';
import ReferenceDetailsModal from '../../../../components/ReferenceDetailsModal/ReferenceDetailsModal';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '../../../../components/ui/table';
import { referenceAPI } from '../../../../api/references';
import {
  referenceKeys,
  referenceQueryTiming,
  useDeleteReference,
  useReferenceById,
  useReferences,
  useSendReferenceEmail,
  useUpdateReferenceStatus
} from '../../../../hooks/useReferences';

const selectClass =
  'h-10 w-full cursor-pointer appearance-none rounded-sm border border-border-default bg-bg-primary pl-3 pr-10 text-body-sm text-fg-primary hover:border-border-strong focus-visible:border-border-brand focus-visible:outline-none';

const STATUSES = [
  ['Pending', 'Pending', 'warning'],
  ['EmailSent', 'Email sent', 'brand'],
  ['Viewed', 'Viewed', 'brand'],
  ['InProgress', 'In progress', 'warning'],
  ['Completed', 'Completed', 'success'],
  ['Rejected', 'Rejected', 'error'],
  ['Expired', 'Expired', 'gray'],
  ['Bounced', 'Bounced', 'error']
];

const statusMeta = (status) => STATUSES.find(([value]) => value === status) || [status, status || 'Pending', 'gray'];

const fieldText = (value) => (!value || value === 'N/A' ? '—' : value);

const formatWhen = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'd MMM yyyy');
};

const workerName = (worker) => {
  if (!worker || typeof worker === 'string') return '—';
  const name = [worker.firstName, worker.lastName].filter(Boolean).join(' ');
  return name || '—';
};

const progressText = (progress) => {
  if (!progress?.totalQuestions) return '—';
  return `${progress.percentageComplete || 0}%`;
};

const emailActivity = (tracking) => {
  if (tracking?.emailBounced) return ['Bounced', 'error'];
  if (tracking?.opened) return ['Opened', 'success'];
  if (tracking?.clicked) return ['Clicked', 'brand'];
  if (tracking?.emailsSent > 0) return ['Sent', 'brand'];
  return ['Not sent', 'gray'];
};

const ViewAllReference = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const searchFromUrl = params.get('search') || '';
  const [searchInput, setSearchInput] = useState(searchFromUrl);
  const [selectedReferenceId, setSelectedReferenceId] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);
  const [nextStatus, setNextStatus] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);

  const page = Math.max(1, Number(params.get('page') || '1') || 1);
  const rowsPerPage = Number(params.get('limit') || '20') || 20;
  const sort = params.get('sort') || '-createdAt';
  const status = params.get('status') || '';
  const workerId = params.get('workerId') || '';
  const sortOrder = sort.startsWith('-') ? 'desc' : 'asc';
  const sortBy = sort.replace(/^-/, '') || 'createdAt';

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (searchFromUrl.trim()) count += 1;
    if (status) count += 1;
    if (workerId) count += 1;
    if (sort && sort !== '-createdAt') count += 1;
    return count;
  }, [searchFromUrl, status, workerId, sort]);

  useEffect(() => {
    if (activeFiltersCount > 0) setShowFiltersPanel(true);
  }, [activeFiltersCount]);

  const list = useReferences({
    page,
    limit: rowsPerPage,
    status: status || null,
    workerId: workerId || null,
    search: searchFromUrl || null,
    sortBy,
    sortOrder
  });
  const references = list.data?.data?.data?.references || [];
  const totalReferences = list.data?.data?.data?.total || 0;
  const totalPages = list.data?.data?.data?.totalPages || 1;

  const detail = useReferenceById(selectedReferenceId, { enabled: !!selectedReferenceId });
  const sendEmail = useSendReferenceEmail();
  const updateStatus = useUpdateReferenceStatus();
  const removeReference = useDeleteReference();

  useEffect(() => {
    document.title = 'References | Admin';
  }, []);

  useEffect(() => {
    setSearchInput(searchFromUrl);
  }, [searchFromUrl]);

  useEffect(() => {
    const handle = setTimeout(() => {
      const search = searchInput.trim();
      if (search === searchFromUrl) return;
      const next = new URLSearchParams(params);
      if (search) next.set('search', search);
      else next.delete('search');
      next.delete('page');
      setParams(next);
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput, searchFromUrl, params, setParams]);

  const setFilter = (key, value, defaultValue = '') => {
    const next = new URLSearchParams(params);
    if (!value || value === defaultValue) next.delete(key);
    else next.set(key, value);
    next.delete('page');
    setParams(next);
  };

  const goToPage = (nextPage) => {
    const next = new URLSearchParams(params);
    if (nextPage <= 1) next.delete('page');
    else next.set('page', String(nextPage));
    setParams(next);
  };

  const resetFilters = () => {
    setSearchInput('');
    setParams(new URLSearchParams());
  };

  const warmDetail = (id) => {
    queryClient.prefetchQuery({
      queryKey: referenceKeys.detail(id),
      queryFn: () => referenceAPI.getReferenceById(id),
      staleTime: referenceQueryTiming.freshMs
    });
  };

  const errorMessage = list.error?.response?.data?.message || 'References could not be loaded. Try again.';

  return (
    <>
      <WorkerNavbar />
      <div className="min-h-screen bg-bg-secondary">
        <AdminSidebar navigate={navigate} />
        <main className="ml-[72px] flex h-dvh w-[calc(100%-72px)] min-w-0 flex-col overflow-hidden px-3 pb-4 pt-[108px] transition-[margin,width] duration-200 ease-out sm:px-4 min-[769px]:pt-[94px] min-[900px]:ml-[var(--admin-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--admin-sidebar-width,280px))]">
          <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col">
            <div className="max-h-[45dvh] shrink-0 overflow-y-auto min-[900px]:max-h-none">
              <nav aria-label="breadcrumb" className="mb-4 sm:mb-5">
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
                  <li className="font-medium text-fg-primary">References</li>
                </ol>
              </nav>

              <header className="mb-4 flex flex-col gap-4 sm:mb-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <h1 className="text-display-xs font-semibold text-fg-primary">References</h1>
                  <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary sm:mt-2">
                    Manage and monitor all reference checks.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    className="cursor-pointer"
                    aria-expanded={showFiltersPanel}
                    aria-controls="reference-filters"
                    onClick={() => setShowFiltersPanel((prev) => !prev)}
                  >
                    <ListFilter className="h-4 w-4" aria-hidden="true" />
                    {showFiltersPanel ? 'Hide filters' : 'Show filters'}
                    {activeFiltersCount > 0 ? (
                      <Badge variant="brand" size="sm" className="ml-0.5 tabular-nums">
                        {activeFiltersCount}
                      </Badge>
                    ) : null}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    className="cursor-pointer"
                    leadingIcon={<RefreshCw aria-hidden="true" />}
                    loading={list.isFetching && !list.isLoading}
                    onClick={() => list.refetch()}
                  >
                    Refresh
                  </Button>
                </div>
              </header>

              <div className="mb-4 flex flex-col gap-3 sm:mb-5 sm:gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-body-sm tabular-nums text-fg-secondary" aria-live="polite">
                    {list.isLoading
                      ? 'Loading references…'
                      : `${totalReferences} reference${totalReferences === 1 ? '' : 's'}`}
                    {list.isFetching && !list.isLoading ? ' · updating' : ''}
                  </p>
                  {workerId ? (
                    <p className="text-body-sm text-fg-secondary">
                      Filtered to one worker.{' '}
                      <button
                        type="button"
                        onClick={() => setFilter('workerId', '')}
                        className="cursor-pointer font-medium text-fg-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                      >
                        Show all
                      </button>
                    </p>
                  ) : null}
                </div>

                {showFiltersPanel ? (
                  <section
                    id="reference-filters"
                    className="rounded-sm border border-border-default bg-bg-elevated p-3 sm:p-4"
                    aria-label="Reference filters"
                  >
                    <div className="mb-3 flex items-center justify-between gap-3 sm:mb-4">
                      <div className="flex min-w-0 items-center gap-2">
                        <ListFilter className="h-4 w-4 shrink-0 text-fg-secondary" aria-hidden="true" />
                        <p className="text-body-md font-semibold text-fg-primary">Filters</p>
                        {activeFiltersCount > 0 ? (
                          <Badge variant="brand" size="sm" className="tabular-nums">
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
                      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
                      onSubmit={(event) => event.preventDefault()}
                    >
                      <label className="relative sm:col-span-2 lg:col-span-2">
                        <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Search</span>
                        <span className="relative block">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
                          <input
                            value={searchInput}
                            onChange={(event) => setSearchInput(event.target.value)}
                            placeholder="Name, email, or company"
                            className="h-10 w-full rounded-sm border border-border-default bg-bg-primary pl-9 pr-3 text-body-sm text-fg-primary placeholder:text-fg-tertiary hover:border-border-strong focus-visible:border-border-brand focus-visible:outline-none"
                          />
                        </span>
                      </label>
                      <div>
                        <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Status</span>
                        <FilterSelect label="Status" value={status} onChange={(value) => setFilter('status', value)}>
                          <option value="">All statuses</option>
                          {STATUSES.map(([value, label]) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </FilterSelect>
                      </div>
                      <div>
                        <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Sort</span>
                        <FilterSelect label="Sort" value={sort} onChange={(value) => setFilter('sort', value, '-createdAt')}>
                          <option value="-createdAt">Newest</option>
                          <option value="createdAt">Oldest</option>
                          <option value="status">Status</option>
                          <option value="-completedAt">Recently completed</option>
                        </FilterSelect>
                      </div>
                      <div className="flex items-end sm:col-span-2 lg:col-span-4">
                        <Button
                          type="button"
                          variant="secondary"
                          size="md"
                          className="cursor-pointer"
                          onClick={resetFilters}
                          disabled={activeFiltersCount === 0}
                        >
                          Reset filters
                        </Button>
                      </div>
                    </form>
                  </section>
                ) : null}
              </div>
            </div>

            {list.isError ? (
              <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
                <p className="font-medium">References could not be loaded</p>
                <p className="mt-1 text-body-sm">{errorMessage}</p>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  destructive
                  className="mt-3 cursor-pointer"
                  onClick={() => list.refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : (
              <Table
                aria-label="References"
                aria-busy={list.isFetching}
                className="min-w-[72rem]"
                containerClassName="min-h-0 flex-1"
                footer={
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                    <label className="relative flex items-center gap-3 text-body-sm text-fg-secondary">
                      Rows
                      <span className="relative">
                        <select
                          className={`${selectClass} min-w-[5.5rem]`}
                          value={String(rowsPerPage)}
                          onChange={(event) => setFilter('limit', event.target.value, '20')}
                        >
                          <option value="10">10</option>
                          <option value="20">20</option>
                          <option value="50">50</option>
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
                      </span>
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                        onClick={() => goToPage(page - 1)}
                        disabled={page <= 1}
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        Previous
                      </button>
                      <span className="min-w-24 text-center text-body-sm tabular-nums text-fg-secondary">
                        Page {page} of {totalPages || 1}
                      </span>
                      <button
                        type="button"
                        className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                        onClick={() => goToPage(page + 1)}
                        disabled={page >= totalPages}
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
                    {['Name', 'Contact', 'Company', 'Worker', 'Status', 'Progress', 'Created', 'Actions'].map((heading) => (
                      <TableHead
                        key={heading}
                        className={heading === 'Actions' ? 'w-[1%] whitespace-nowrap text-left' : undefined}
                      >
                        {heading}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.isLoading &&
                    Array.from({ length: 6 }).map((_, index) => (
                      <TableRow key={index}>
                        <TableCell colSpan={8}>
                          <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
                        </TableCell>
                      </TableRow>
                    ))}
                  {!list.isLoading && references.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="h-32 text-center text-fg-secondary">
                        No references match these filters.
                      </TableCell>
                    </TableRow>
                  )}
                  {!list.isLoading &&
                    references.map((reference) => {
                      const [, statusLabel, statusVariant] = statusMeta(reference.status);
                      const [activityLabel, activityVariant] = emailActivity(reference.emailTracking);
                      const worker = reference.worker;
                      const workerIdValue = worker && typeof worker === 'object' ? worker._id : null;
                      return (
                        <TableRow key={reference._id}>
                          <TableCell className="max-w-[14rem]">
                            <button
                              type="button"
                              className="cursor-pointer text-left font-medium text-fg-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                              onMouseEnter={() => warmDetail(reference._id)}
                              onFocus={() => warmDetail(reference._id)}
                              onClick={() => setSelectedReferenceId(reference._id)}
                            >
                              <span className="line-clamp-1">{fieldText(reference.referenceInfo?.name)}</span>
                            </button>
                          </TableCell>
                          <TableCell className="max-w-[16rem]">
                            <p className="truncate text-body-sm text-fg-primary">
                              {fieldText(reference.referenceInfo?.email)}
                            </p>
                            <p className="mt-0.5 truncate text-body-sm tabular-nums text-fg-secondary">
                              {fieldText(reference.referenceInfo?.phone)}
                            </p>
                          </TableCell>
                          <TableCell className="max-w-[12rem]">
                            <span className="line-clamp-1">{fieldText(reference.referenceInfo?.company)}</span>
                          </TableCell>
                          <TableCell className="max-w-[11rem] whitespace-nowrap">
                            {workerIdValue ? (
                              <button
                                type="button"
                                className="cursor-pointer text-left font-medium text-fg-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                                onClick={() => navigate(`/worker-details/${workerIdValue}`)}
                              >
                                {workerName(worker)}
                              </button>
                            ) : (
                              workerName(worker)
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              <Badge variant={statusVariant} size="lg" fill="subtle">{statusLabel}</Badge>
                              <Badge variant={activityVariant} size="lg" fill="subtle">{activityLabel}</Badge>
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap tabular-nums text-body-sm">
                            {progressText(reference.progress)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap tabular-nums text-body-sm">
                            {formatWhen(reference.createdAt)}
                          </TableCell>
                          <TableCell className="w-[1%] whitespace-nowrap text-left">
                            <div className="-ml-3 flex items-center justify-start gap-0.5">
                              <ActionIcon
                                label="Send email"
                                onClick={() => sendEmail.mutate(reference._id)}
                                disabled={sendEmail.isPending}
                                className="text-fg-brand hover:bg-bg-brand-subtle"
                              >
                                <Mail className="h-4 w-4" aria-hidden="true" />
                              </ActionIcon>
                              <ActionIcon
                                label="Update status"
                                onClick={() => {
                                  setStatusTarget(reference);
                                  setNextStatus(reference.status || 'Pending');
                                }}
                                className="text-fg-primary hover:bg-bg-secondary"
                              >
                                <Pencil className="h-4 w-4" aria-hidden="true" />
                              </ActionIcon>
                              <ActionIcon
                                label="Delete"
                                onClick={() => setDeleteTarget(reference)}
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

      <ReferenceDetailsModal
        open={!!selectedReferenceId}
        onClose={() => setSelectedReferenceId(null)}
        reference={detail.data?.data}
        isLoading={detail.isLoading}
        error={detail.error}
        onRetry={detail.refetch}
        onSendEmail={(id) => sendEmail.mutate(id)}
        showEmailTracking
        showVerificationTab={false}
        title="Reference details"
      />

      {statusTarget ? (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-bg-overlay p-4" role="presentation">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reference-status-title"
            className="w-full max-w-md rounded-sm border border-border-default bg-bg-elevated p-5"
          >
            <h2 id="reference-status-title" className="text-body-md font-medium text-fg-primary">
              Update status
            </h2>
            <p className="mt-2 text-body-sm text-fg-secondary">
              {fieldText(statusTarget.referenceInfo?.name)}
            </p>
            <label className="relative mt-4 block">
              <span className="sr-only">New status</span>
              <select
                className={`${selectClass} w-full cursor-pointer`}
                value={nextStatus}
                onChange={(event) => setNextStatus(event.target.value)}
              >
                {STATUSES.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="h-10 cursor-pointer rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                onClick={() => setStatusTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="h-10 cursor-pointer rounded-sm bg-bg-brand-solid px-3 text-body-sm font-medium text-fg-on-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={!nextStatus || updateStatus.isPending}
                onClick={() => {
                  updateStatus.mutate(
                    { id: statusTarget._id, status: nextStatus, notes: 'Status updated by admin' },
                    { onSuccess: () => setStatusTarget(null) }
                  );
                }}
              >
                {updateStatus.isPending ? 'Updating…' : 'Update status'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {deleteTarget ? (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-bg-overlay p-4" role="presentation">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="reference-delete-title"
            className="w-full max-w-md rounded-sm border border-border-default bg-bg-elevated p-5"
          >
            <h2 id="reference-delete-title" className="text-body-md font-medium text-fg-primary">
              Delete this reference?
            </h2>
            <p className="mt-2 text-body-sm text-fg-secondary">
              {fieldText(deleteTarget.referenceInfo?.name)} ({fieldText(deleteTarget.referenceInfo?.email)}) will be removed. This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="h-10 cursor-pointer rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                onClick={() => setDeleteTarget(null)}
                disabled={removeReference.isPending}
              >
                Cancel
              </button>
              <button
                type="button"
                className="h-10 cursor-pointer rounded-sm bg-bg-error-solid px-3 text-body-sm font-medium text-fg-on-error focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={removeReference.isPending}
                onClick={() => {
                  removeReference.mutate(deleteTarget._id, { onSuccess: () => setDeleteTarget(null) });
                }}
              >
                {removeReference.isPending ? 'Deleting…' : 'Delete reference'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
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

const FilterSelect = ({ label, value, onChange, children, className = '' }) => (
  <label className={`relative block ${className}`}>
    <span className="sr-only">{label}</span>
    <select className={selectClass} value={value} onChange={(event) => onChange(event.target.value)}>
      {children}
    </select>
    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
  </label>
);

export default ViewAllReference;
