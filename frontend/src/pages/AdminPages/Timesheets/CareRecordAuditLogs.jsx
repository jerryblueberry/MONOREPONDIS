import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ListFilter,
  Search,
} from 'lucide-react';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import { RecordRows, RecordTabs, filterSelectClass } from '../../../components/admin/RecordCard';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { FormDrawer } from '../../../components/ui/dialog';
import { DateField } from '../../../components/ui/fields';
import { Input } from '../../../components/ui/input/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import api from '../../../api/axios';
import {
  formatFilterDateForApi,
  parseFilterDateFromApi,
} from '../../Timesheet/WorkerTimesheet/timesheetHelpers';

const RECORD_TABS = ['All', 'Timesheets', 'Progress notes'];
const TAB_TO_ENTITY = [undefined, 'Timesheet', 'ProgressNote'];
const cellRule = 'shadow-[inset_0_-1px_0_var(--border-default)]';

const ACTION_OPTIONS = [
  'created',
  'updated',
  'submitted',
  'approved',
  'rejected',
  'returned',
  'shared',
  'status_changed',
  'deleted',
  'archived',
  'addendum',
  'exported',
  'acknowledged',
  'reviewed',
];

const actionVariant = (action) => {
  const key = String(action || '').toLowerCase();
  if (['submitted', 'approved', 'created', 'acknowledged', 'reviewed', 'restored'].includes(key)) {
    return 'success';
  }
  if (['rejected', 'deleted'].includes(key)) return 'error';
  if (['status_changed', 'returned', 'archived'].includes(key)) return 'warning';
  if (['exported', 'shared', 'read'].includes(key)) return 'brand';
  return 'gray';
};

const formatWhen = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'd MMM yyyy · HH:mm');
};

const shortId = (value) => {
  const id = String(value || '');
  if (id.length <= 10) return id || '—';
  return `${id.slice(0, 6)}…${id.slice(-4)}`;
};

const personLabel = (person) => {
  if (!person) return '—';
  return person.name || person.email || '—';
};

const labelOf = (value) => String(value || '—').replace(/_/g, ' ');

const actionLabelOf = (log) => log?.actionLabel || labelOf(log?.action);

const entityLabelOf = (log) =>
  log?.entityTypeLabel ||
  (log?.entityType === 'Timesheet' ? 'Timesheet' : 'Progress note');

const fieldLabelOf = (row) => row?.label || labelOf(row?.field);

const displayChangeValue = (value) => {
  if (value === undefined || value === null || value === '') return '—';
  return String(value);
};

const changeSummary = (log) => {
  const rows = log?.changeRows || [];
  if (!rows.length) return null;
  if (rows.length === 1) {
    const row = rows[0];
    return `${fieldLabelOf(row)}: ${displayChangeValue(row.from)} → ${displayChangeValue(row.to)}`;
  }
  return `${rows.length} fields changed`;
};

const copyText = async (value, label) => {
  try {
    await navigator.clipboard.writeText(String(value || ''));
    toast.success(`${label} copied`);
  } catch {
    toast.error('Could not copy');
  }
};

const errorMessage = (error) =>
  error?.response?.data?.error?.message ||
  error?.response?.data?.message ||
  'Care record logs could not be loaded.';

const CareRecordAuditLogs = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const searchFromUrl = params.get('q') || '';
  const [searchInput, setSearchInput] = useState(searchFromUrl);
  const [detailLog, setDetailLog] = useState(null);
  const [showFiltersPanel, setShowFiltersPanel] = useState(() =>
    Boolean(
      params.get('action') ||
      params.get('entityId') ||
      params.get('q') ||
      params.get('startDate') ||
      params.get('endDate')
    )
  );

  const entityFromUrl = params.get('entityType') || '';
  const tabIndex = Math.max(
    0,
    TAB_TO_ENTITY.findIndex((value) => (value || '') === entityFromUrl)
  );

  useEffect(() => {
    document.title = 'Care record logs | Admin';
  }, []);

  useEffect(() => {
    setSearchInput(searchFromUrl);
  }, [searchFromUrl]);

  useEffect(() => {
    const handle = setTimeout(() => {
      if (searchInput === searchFromUrl) return;
      const next = new URLSearchParams(params);
      if (searchInput.trim()) next.set('q', searchInput.trim());
      else next.delete('q');
      next.delete('page');
      setParams(next);
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput, searchFromUrl, params, setParams]);

  const query = {
    page: params.get('page') || '1',
    limit: params.get('limit') || '25',
    entityType: params.get('entityType') || undefined,
    action: params.get('action') || undefined,
    entityId: params.get('entityId') || undefined,
    q: searchFromUrl || undefined,
    startDate: params.get('startDate') || undefined,
    endDate: params.get('endDate') || undefined,
  };

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['admin-care-record-audits', query],
    queryFn: async () => {
      const response = await api.get('/admin/care-records/audit-logs', { params: query });
      return response.data?.data;
    },
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  });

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
    const entityType = params.get('entityType');
    const limit = params.get('limit');
    if (entityType) next.set('entityType', entityType);
    if (limit && limit !== '25') next.set('limit', limit);
    setSearchInput('');
    setParams(next);
  };

  const onTabChange = (index) => {
    const entityType = TAB_TO_ENTITY[index];
    setFilter('entityType', entityType || '');
  };

  const filterToRecord = (log) => {
    const next = new URLSearchParams(params);
    next.set('entityId', String(log.entityId));
    if (log.entityType) next.set('entityType', log.entityType);
    next.delete('page');
    setParams(next);
    setShowFiltersPanel(true);
    setDetailLog(null);
  };

  const logs = data?.logs || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0, limit: 25 };
  const policy = data?.policy || null;
  const hasPrev = pagination.page > 1;
  const hasNext = pagination.page < pagination.totalPages;
  const activeFiltersCount = [
    searchFromUrl,
    params.get('action'),
    params.get('entityId'),
    params.get('startDate'),
    params.get('endDate'),
  ].filter(Boolean).length;

  const summaryCards = useMemo(() => {
    const rows = data?.summary?.byTypeAction || [];
    const totals = rows.reduce(
      (acc, row) => {
        acc.total += row.count || 0;
        if (row.entityType === 'Timesheet') acc.timesheets += row.count || 0;
        if (row.entityType === 'ProgressNote') acc.notes += row.count || 0;
        if (['approved', 'rejected', 'returned', 'reviewed'].includes(row.action)) {
          acc.reviews += row.count || 0;
        }
        return acc;
      },
      { total: 0, timesheets: 0, notes: 0, reviews: 0 }
    );
    return [
      { label: 'Events in view', value: String(pagination.total || 0) },
      { label: 'Timesheet events', value: String(totals.timesheets) },
      { label: 'Progress note events', value: String(totals.notes) },
      { label: 'Review actions', value: String(totals.reviews) },
    ];
  }, [data?.summary?.byTypeAction, pagination.total]);

  const detailChangeRows = detailLog?.changeRows?.length
    ? detailLog.changeRows
    : Object.entries(detailLog?.changes || {}).map(([field, value]) => {
        if (value && typeof value === 'object' && ('from' in value || 'to' in value)) {
          return { field, from: value.from, to: value.to };
        }
        return { field, from: undefined, to: value };
      });

  return (
    <>
      <AdminPage mainClassName="overflow-hidden pb-4">
          <div className="flex min-h-0 w-full flex-1 flex-col gap-0">
            <div className="max-h-[45dvh] shrink-0 overflow-y-auto min-[900px]:max-h-none">
              <AdminBreadcrumb
                items={[
                  { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
                  { label: 'Care records', onClick: () => navigate('/time-sheets') },
                  { label: 'Care record logs' },
                ]}
              />

              <header className="mb-4 mt-6 flex flex-col gap-4 sm:mb-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <h1 className="text-display-xs font-semibold text-fg-primary">Care record logs</h1>
                  <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary sm:mt-2">
                    Append-only compliance trail for timesheets and progress notes. Actor, action, subject, and field changes — never clinical note bodies.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-body-sm tabular-nums text-fg-secondary" aria-live="polite">
                    {isLoading
                      ? 'Loading events…'
                      : `${pagination.total} event${pagination.total === 1 ? '' : 's'}`}
                    {isFetching && !isLoading ? ' · updating' : ''}
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    className="cursor-pointer"
                    aria-expanded={showFiltersPanel}
                    aria-controls="care-record-filters"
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
                </div>
              </header>

              <div className="mb-4">
                <RecordTabs
                  label="Record type"
                  tabs={RECORD_TABS}
                  value={tabIndex}
                  onChange={onTabChange}
                />
              </div>

              <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
                {summaryCards.map((card) => (
                  <article
                    key={card.label}
                    className="rounded-sm border border-border-default bg-bg-elevated px-4 py-3"
                  >
                    <p className="text-body-sm text-fg-secondary">{card.label}</p>
                    <p className="mt-1 text-body-md font-medium tabular-nums text-fg-primary">
                      {isLoading ? '—' : card.value}
                    </p>
                  </article>
                ))}
              </div>

              {policy ? (
                <p className="mb-4 text-body-sm text-fg-secondary">
                  {policy.standard || policy.content}
                </p>
              ) : null}

              {showFiltersPanel ? (
                <section
                  id="care-record-filters"
                  className="mb-4 rounded-sm border border-border-default bg-bg-elevated p-3 sm:mb-5 sm:p-4"
                  aria-label="Care record filters"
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
                        placeholder="Search description"
                        leadingIcon={<Search aria-hidden="true" />}
                        className="bg-bg-secondary focus-within:bg-bg-primary"
                      />
                    </label>
                    <div className="min-w-[10rem] flex-1 basis-[10rem] sm:max-w-[12rem]">
                      <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Action</span>
                      <FilterSelect
                        label="Action"
                        value={params.get('action') || ''}
                        onChange={(value) => setFilter('action', value)}
                      >
                        <option value="">All actions</option>
                        {ACTION_OPTIONS.map((action) => (
                          <option key={action} value={action}>
                            {action.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                          </option>
                        ))}
                      </FilterSelect>
                    </div>
                    <label className="min-w-[12rem] flex-1 basis-[12rem] sm:max-w-[16rem]">
                      <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Record id</span>
                      <Input
                        size="md"
                        value={params.get('entityId') || ''}
                        onChange={(event) => setFilter('entityId', event.target.value.trim())}
                        placeholder="Paste timesheet or note id"
                        className="bg-bg-secondary focus-within:bg-bg-primary"
                      />
                    </label>
                    <div className="min-w-[12rem] flex-1 basis-[12rem] sm:max-w-[14rem]">
                      <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">From date</span>
                      <DateField
                        size="md"
                        value={parseFilterDateFromApi(params.get('startDate'))}
                        onChange={(date) => setFilter('startDate', formatFilterDateForApi(date))}
                      />
                    </div>
                    <div className="min-w-[12rem] flex-1 basis-[12rem] sm:max-w-[14rem]">
                      <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">To date</span>
                      <DateField
                        size="md"
                        value={parseFilterDateFromApi(params.get('endDate'))}
                        onChange={(date) => setFilter('endDate', formatFilterDateForApi(date))}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      className="h-10 cursor-pointer shrink-0"
                      onClick={clearFilters}
                      disabled={activeFiltersCount === 0}
                    >
                      Reset filters
                    </Button>
                  </form>
                </section>
              ) : null}
            </div>

            {error ? (
              <div
                className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error"
                role="alert"
              >
                <p className="font-medium">Logs could not be loaded</p>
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
                aria-label="Care record audit logs"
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
                          value={params.get('limit') || '25'}
                          onChange={(event) =>
                            setFilter('limit', event.target.value === '25' ? '' : event.target.value)
                          }
                        >
                          <option value="10">10</option>
                          <option value="25">25</option>
                          <option value="50">50</option>
                          <option value="100">100</option>
                        </select>
                        <ChevronDown
                          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary"
                          aria-hidden="true"
                        />
                      </span>
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                        onClick={() => goToPage(pagination.page - 1)}
                        disabled={!hasPrev}
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        Previous
                      </button>
                      <span className="min-w-24 text-center text-body-sm tabular-nums text-fg-secondary">
                        Page {pagination.page} of {pagination.totalPages || 1}
                      </span>
                      <button
                        type="button"
                        className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                        onClick={() => goToPage(pagination.page + 1)}
                        disabled={!hasNext}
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
                    {['When', 'Record', 'Action', 'Description', 'Actor', 'Subject', 'Changes'].map(
                      (heading) => (
                        <TableHead key={heading}>{heading}</TableHead>
                      )
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody className="[&>tr:last-child>td]:shadow-none">
                  {isLoading
                    ? Array.from({ length: 6 }).map((_, index) => (
                      <TableRow key={index}>
                        <TableCell colSpan={7} className={cellRule}>
                          <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
                        </TableCell>
                      </TableRow>
                    ))
                    : null}

                  {!isLoading && logs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className={`h-32 text-center text-fg-secondary ${cellRule}`}>
                        No audit events match these filters.
                      </TableCell>
                    </TableRow>
                  ) : null}

                  {!isLoading
                    ? logs.map((log) => {
                      const summary = changeSummary(log);
                      return (
                        <TableRow key={log.id}>
                          <TableCell className={`${cellRule} tabular-nums text-body-sm`}>
                            <time dateTime={log.createdAtIso || log.createdAt}>
                              {formatWhen(log.createdAt)}
                            </time>
                          </TableCell>
                          <TableCell className={cellRule}>
                            <div className="flex flex-col gap-1">
                              <Badge
                                variant={log.entityType === 'Timesheet' ? 'brand' : 'gray'}
                                size="lg"
                              >
                                {entityLabelOf(log)}
                              </Badge>
                              <span className="font-mono text-body-sm text-fg-secondary">
                                {shortId(log.entityId)}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className={cellRule}>
                            <Badge variant={actionVariant(log.action)} size="lg">
                              {actionLabelOf(log)}
                            </Badge>
                          </TableCell>
                          <TableCell className={`${cellRule} max-w-[20rem] text-body-sm text-fg-primary`}>
                            {log.description || '—'}
                          </TableCell>
                          <TableCell className={`${cellRule} text-body-sm`}>
                            <div>{personLabel(log.actor)}</div>
                            {log.actor?.role ? (
                              <div className="capitalize text-fg-secondary">{log.actor.role}</div>
                            ) : null}
                          </TableCell>
                          <TableCell className={`${cellRule} text-body-sm`}>
                            {personLabel(log.subject)}
                          </TableCell>
                          <TableCell className={cellRule}>
                            <button
                              type="button"
                              className="cursor-pointer text-left text-body-sm text-fg-brand underline-offset-2 hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                              onClick={() => setDetailLog(log)}
                            >
                              {summary || 'View event'}
                            </button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                    : null}
                </TableBody>
              </Table>
            )}
          </div>
      </AdminPage>

      <FormDrawer
        open={Boolean(detailLog)}
        onOpenChange={(open) => {
          if (!open) setDetailLog(null);
        }}
        title="Audit trail"
        description={detailLog?.description || undefined}
        onClose={() => setDetailLog(null)}
        footer={(
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full cursor-pointer"
              onClick={() => setDetailLog(null)}
            >
              Close
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full cursor-pointer"
              disabled={!detailLog}
              onClick={() => detailLog && filterToRecord(detailLog)}
            >
              Filter to record
            </Button>
          </div>
        )}
      >
        {detailLog ? (
          <div className="flex flex-col gap-6">
            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={actionVariant(detailLog.action)} size="lg">
                  {actionLabelOf(detailLog)}
                </Badge>
                <Badge
                  variant={detailLog.entityType === 'Timesheet' ? 'brand' : 'gray'}
                  size="lg"
                >
                  {entityLabelOf(detailLog)}
                </Badge>
              </div>
              <RecordRows
                compact
                rows={[
                  ['When', (
                    <span>
                      <span className="tabular-nums">{formatWhen(detailLog.createdAt)}</span>
                      <span className="mt-0.5 block text-body-sm text-fg-secondary tabular-nums">
                        {(detailLog.createdAtIso || new Date(detailLog.createdAt).toISOString())} UTC
                      </span>
                    </span>
                  )],
                  ['Who', <PersonValue person={detailLog.actor} />],
                  ['About', <PersonValue person={detailLog.subject} />],
                  ['Event id', <IdValue value={detailLog.id} label="Event id" />],
                  ['Record id', <IdValue value={detailLog.entityId} label="Record id" />],
                  detailLog.ipAddress ? ['Source IP', (
                    <span className="font-mono text-body-sm tabular-nums">{detailLog.ipAddress}</span>
                  )] : null,
                ]}
              />
            </section>

            <section className="flex flex-col gap-3">
              <h3 className="text-body-md font-semibold text-fg-primary">What changed</h3>
              {detailChangeRows.length ? (
                <ul className="grid gap-2">
                  {detailChangeRows.map((row) => (
                    <li
                      key={row.field}
                      className="rounded-sm border border-border-default bg-bg-secondary px-3 py-2.5"
                    >
                      <p className="text-body-sm font-medium text-fg-primary">
                        {fieldLabelOf(row)}
                      </p>
                      <p className="mt-1.5 flex flex-wrap items-center gap-2 text-body-sm">
                        <span className="rounded-sm bg-bg-elevated px-2 py-0.5 font-mono text-fg-secondary">
                          {displayChangeValue(row.from)}
                        </span>
                        <span className="text-fg-tertiary" aria-hidden="true">→</span>
                        <span className="rounded-sm bg-bg-elevated px-2 py-0.5 font-mono text-fg-primary">
                          {displayChangeValue(row.to)}
                        </span>
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body-sm text-fg-secondary">
                  No field-level changes for this event.
                </p>
              )}
            </section>
          </div>
        ) : null}
      </FormDrawer>
    </>
  );
};

const FilterSelect = ({ label, value, onChange, children }) => (
  <label className="relative block">
    <span className="sr-only">{label}</span>
    <select className={filterSelectClass} value={value} onChange={(event) => onChange(event.target.value)}>
      {children}
    </select>
    <ChevronDown
      className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary"
      aria-hidden="true"
    />
  </label>
);

const PersonValue = ({ person }) => {
  if (!person) return '—';
  return (
    <span>
      <span className="text-body-md text-fg-primary">{personLabel(person)}</span>
      {person.role ? (
        <span className="text-body-sm capitalize text-fg-secondary"> · {person.role}</span>
      ) : null}
      {person.email ? (
        <span className="mt-0.5 block text-body-sm text-fg-secondary">{person.email}</span>
      ) : null}
    </span>
  );
};

const IdValue = ({ value, label }) => {
  if (!value) return '—';
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <code className="truncate font-mono text-body-sm text-fg-primary" title={value}>
        {shortId(value)}
      </code>
      <button
        type="button"
        aria-label={`Copy ${label}`}
        title={value}
        className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
        onClick={() => copyText(value, label)}
      >
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </span>
  );
};

export default CareRecordAuditLogs;
