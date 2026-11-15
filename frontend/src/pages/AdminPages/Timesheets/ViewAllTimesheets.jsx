import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, startOfMonth } from 'date-fns';
import toast from 'react-hot-toast';
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Home,
  ListFilter,
  RefreshCw,
  Search,
  XCircle
} from 'lucide-react';
import WorkerNavbar from '../../../components/Navbar/WorkerNavbar';
import AdminSidebar from '../../../components/adminSidebar/AdminSidebar';
import ProgressNoteDrawer from '../../../components/ProgressNote/WorkerProgressNote/ProgressNoteDrawer';
import ProgressNoteReviewQueue from '../../../components/ProgressNote/AdminProgressNoteReview/ProgressNoteReviewQueue';
import StatusChip from '../../../components/careRecord/StatusChip';
import ComplianceIcons from '../../../components/careRecord/ComplianceIcons';
import ComplianceChecklist from '../../../components/careRecord/ComplianceChecklist';
import DrawerSection from '../../../components/careRecord/DrawerSection';
import BulkPreflightModal from '../../../components/careRecord/BulkPreflightModal';
import ViewModeToggle from '../../../components/careRecord/ViewModeToggle';
import SessionCalendar from '../../../components/careRecord/SessionCalendar';
import { downloadTimesheetCsv, monthDateBounds } from '../../../utils/exportCsv';
import {
  RecordRows,
  RecordTabs,
  filterSelectClass,
} from '../../../components/admin/RecordCard';
import { Checkbox } from '../../../components/ui/checkbox';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { FormDialog, FormDrawer } from '../../../components/ui/dialog';
import { DateField } from '../../../components/ui/fields';
import { Input } from '../../../components/ui/input/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '../../../components/ui/table';
import api from '../../../api/axios';
import { useAuth } from '../../../hooks/useAuth';
import { COMPLIANCE_BLOCKERS, messageForBlocker } from '../../../constants/careRecordBlockers';
import {
  STATUS_FILTER_OPTIONS,
  WORK_TYPE_OPTIONS,
  formatFilterDateForApi,
  formatPersonName,
  getWorkTypeInfo,
  parseFilterDateFromApi
} from '../../Timesheet/WorkerTimesheet/timesheetHelpers';

const cellRule = 'shadow-[inset_0_-1px_0_var(--border-default)]';

const timesheetKeys = {
  all: ['admin-timesheets'],
  list: (query) => [...timesheetKeys.all, 'list', query]
};

const formatWhen = (value, withTime = false) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, withTime ? 'd MMM yyyy, h:mm a' : 'd MMM yyyy');
};

const formatHours = (hours) => {
  const value = Number(hours || 0);
  if (!Number.isFinite(value)) return '0h 0m';
  const h = Math.floor(value);
  const m = Math.round((value - h) * 60);
  return `${h}h ${m}m`;
};

const formatMoney = (amount) => {
  const value = Number(amount || 0);
  if (!Number.isFinite(value)) return '$0.00';
  return `$${value.toFixed(2)}`;
};

const formatClockShort = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'd MMM · h:mm a');
};

const breakSummary = (breaks) => {
  if (!Array.isArray(breaks) || breaks.length === 0) {
    return { label: '—', minutes: 0, count: 0 };
  }
  const minutes = breaks.reduce((sum, item) => {
    const duration = Number(item?.duration);
    if (Number.isFinite(duration) && duration > 0) return sum + duration;
    if (item?.startTime && item?.endTime) {
      const start = new Date(item.startTime).getTime();
      const end = new Date(item.endTime).getTime();
      if (!Number.isNaN(start) && !Number.isNaN(end) && end > start) {
        return sum + Math.round((end - start) / 60000);
      }
    }
    return sum;
  }, 0);
  const count = breaks.length;
  if (minutes > 0) {
    return {
      label: count === 1 ? `${minutes}m` : `${count} · ${minutes}m`,
      minutes,
      count,
    };
  }
  return {
    label: count === 1 ? '1 break' : `${count} breaks`,
    minutes: 0,
    count,
  };
};

const workerOf = (row) => {
  if (Array.isArray(row?.worker) && row.worker[0]) return row.worker[0];
  if (row?.worker && typeof row.worker === 'object') return row.worker;
  if (row?.workerId && typeof row.workerId === 'object') return row.workerId;
  return null;
};

const errorMessage = (error) =>
  error?.response?.data?.message ||
  error?.response?.data?.error?.message ||
  'Timesheets could not be loaded.';

const ViewAllTimesheets = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canForceApprove = Array.isArray(user?.permissions)
    && user.permissions.includes('timesheet:forceApprove');
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'progress-notes' ? 'progress-notes' : 'timesheets';
  const layout = params.get('layout') === 'calendar' ? 'calendar' : 'list';
  const searchFromUrl = params.get('clientName') || '';
  const [searchInput, setSearchInput] = useState(searchFromUrl);
  const [showFiltersPanel, setShowFiltersPanel] = useState(() =>
    Boolean(
      params.get('status') ||
      params.get('workType') ||
      params.get('clientName') ||
      params.get('billable') ||
      params.get('startDate') ||
      params.get('endDate') ||
      (params.get('sort') && params.get('sort') !== 'newest')
    )
  );
  const [selectedIds, setSelectedIds] = useState([]);
  const [detailRow, setDetailRow] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectPermanent, setRejectPermanent] = useState(false);
  const [forceTarget, setForceTarget] = useState(null);
  const [forceReason, setForceReason] = useState('');
  const [bulkPreflightOpen, setBulkPreflightOpen] = useState(false);
  const [bulkPreflightData, setBulkPreflightData] = useState(null);
  const [bulkPreflightLoading, setBulkPreflightLoading] = useState(false);
  const [bulkRejectOpen, setBulkRejectOpen] = useState(false);
  const [bulkRejectReason, setBulkRejectReason] = useState('');
  const [progressNoteDrawer, setProgressNoteDrawer] = useState({ open: false, timesheet: null });

  useEffect(() => {
    setSearchInput(searchFromUrl);
  }, [searchFromUrl]);

  useEffect(() => {
    document.title = view === 'progress-notes' ? 'Progress notes | Admin' : 'Timesheets | Admin';
  }, [view]);

  useEffect(() => {
    const handle = setTimeout(() => {
      if (searchInput === searchFromUrl) return;
      const next = new URLSearchParams(params);
      if (searchInput.trim()) next.set('clientName', searchInput.trim());
      else next.delete('clientName');
      next.delete('page');
      setParams(next);
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput, searchFromUrl, params, setParams]);

  useEffect(() => {
    setSelectedIds([]);
  }, [params.toString()]);

  const calendarMonth = useMemo(() => {
    const raw = params.get('calMonth');
    if (raw && /^\d{4}-\d{2}$/.test(raw)) {
      const [year, month] = raw.split('-').map(Number);
      return new Date(year, month - 1, 1);
    }
    const start = params.get('startDate');
    if (start) {
      const parsed = new Date(start);
      if (!Number.isNaN(parsed.getTime())) return startOfMonth(parsed);
    }
    return startOfMonth(new Date());
  }, [params]);

  const query = useMemo(() => {
    const base = {
      page: params.get('page') || '1',
      limit: params.get('limit') || '20',
      sort: params.get('sort') || 'newest',
      clientName: searchFromUrl || undefined,
      status: params.get('status') || undefined,
      workType: params.get('workType') || undefined,
      billable: params.get('billable') || undefined,
      startDate: params.get('startDate') || undefined,
      endDate: params.get('endDate') || undefined,
    };
    if (layout !== 'calendar') return base;
    const bounds = monthDateBounds(calendarMonth);
    return {
      ...base,
      startDate: bounds.startDate,
      endDate: bounds.endDate,
      page: '1',
      limit: '500',
      sort: 'date-asc',
    };
  }, [params, searchFromUrl, layout, calendarMonth]);

  const listQuery = useQuery({
    queryKey: timesheetKeys.list(query),
    queryFn: async () => {
      const response = await api.get('/timesheet', { params: query });
      return response.data;
    },
    enabled: view === 'timesheets',
    staleTime: 30_000
  });

  const invalidateList = () => queryClient.invalidateQueries({ queryKey: timesheetKeys.all });

  const approveMutation = useMutation({
    mutationFn: ({ id, forceWithoutNote, forceReason: reason }) =>
      api.patch(`/timesheet/${id}/approve`, {
        ...(forceWithoutNote
          ? { forceWithoutNote: true, forceReason: reason }
          : {}),
      }),
    onSuccess: (response) => {
      const warnings = response.data?.warnings || [];
      toast.success(warnings.length ? `Approved with warnings: ${warnings.join('; ')}` : 'Timesheet approved');
      setForceTarget(null);
      setForceReason('');
      invalidateList();
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  const requestApprove = (row) => {
    if (!row?._id) return;
    const canApprove = row.compliance == null || row.compliance.canApprove;
    if (canApprove) {
      approveMutation.mutate({ id: row._id });
      return;
    }
    const blockers = row.compliance?.blockers || [];
    const onlyNote =
      blockers.length > 0
      && blockers.every((b) => b === COMPLIANCE_BLOCKERS.NOTE_REQUIRED);
    if (canForceApprove && onlyNote) {
      setForceTarget(row);
      setForceReason('');
      return;
    }
    toast.error(
      blockers.map((b) => messageForBlocker(b)).filter(Boolean).join(' · ')
      || 'This timesheet cannot be approved yet',
    );
  };

  const rejectMutation = useMutation({
    mutationFn: ({ id, rejectionReason, permanentReject }) =>
      api.patch(`/timesheet/${id}/reject`, {
        rejectionReason,
        ...(permanentReject
          ? { mode: 'reject', rejectionReasonCode: 'other' }
          : {}),
      }),
    onSuccess: (response) => {
      const status = response.data?.timesheet?.status;
      toast.success(status === 'returned' ? 'Timesheet returned' : 'Timesheet rejected');
      setRejectTarget(null);
      setRejectReason('');
      setRejectPermanent(false);
      invalidateList();
    },
    onError: (error) => toast.error(errorMessage(error))
  });

  const runBulkApprovePreflight = async () => {
    if (!selectedIds.length) return;
    setBulkPreflightLoading(true);
    try {
      const response = await api.patch('/timesheet/bulk-approve', {
        timesheetIds: selectedIds,
        dryRun: true,
      });
      setBulkPreflightData(response.data);
      setBulkPreflightOpen(true);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBulkPreflightLoading(false);
    }
  };

  const confirmBulkApprove = async () => {
    if (!selectedIds.length) return;
    setBulkPreflightLoading(true);
    try {
      const response = await api.patch('/timesheet/bulk-approve', { timesheetIds: selectedIds });
      const payload = response.data || {};
      const approvedCount =
        (payload.approved?.length || 0) + (payload.forced?.length || 0);
      const blockedCount = payload.blocked?.length || 0;
      toast.success(
        blockedCount
          ? `Approved ${approvedCount} · ${blockedCount} blocked`
          : `Approved ${approvedCount} timesheet${approvedCount === 1 ? '' : 's'}`,
      );
      setBulkPreflightOpen(false);
      setBulkPreflightData(null);
      setSelectedIds([]);
      invalidateList();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBulkPreflightLoading(false);
    }
  };

  const bulkRejectMutation = useMutation({
    mutationFn: ({ timesheetIds, rejectionReason }) =>
      api.patch('/timesheet/bulk-reject', { timesheetIds, rejectionReason }),
    onSuccess: (response) => {
      toast.success(`${response.data?.modifiedCount || selectedIds.length} timesheets rejected`);
      setSelectedIds([]);
      setBulkRejectOpen(false);
      setBulkRejectReason('');
      invalidateList();
    },
    onError: (error) => toast.error(errorMessage(error))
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
    if (view === 'progress-notes') next.set('view', 'progress-notes');
    const limit = params.get('limit');
    if (limit && limit !== '20') next.set('limit', limit);
    setSearchInput('');
    setParams(next);
  };

  const setView = (nextView) => {
    const next = new URLSearchParams(params);
    if (nextView === 'progress-notes') next.set('view', 'progress-notes');
    else next.delete('view');
    next.delete('page');
    setParams(next);
  };

  const setLayout = (nextLayout) => {
    const next = new URLSearchParams(params);
    if (nextLayout === 'calendar') next.set('layout', 'calendar');
    else next.delete('layout');
    next.delete('page');
    setParams(next);
  };

  const setCalendarMonth = (date) => {
    const next = new URLSearchParams(params);
    next.set('calMonth', format(date, 'yyyy-MM'));
    next.set('layout', 'calendar');
    next.delete('page');
    setParams(next);
  };

  const timesheets = listQuery.data?.data?.timesheets || [];
  const pagination = listQuery.data?.data?.pagination || {};
  const analytics = listQuery.data?.data?.analytics || {};
  const page = pagination.current || Number(query.page) || 1;
  const totalPages = pagination.pages || 1;
  const total = pagination.total || 0;
  const hasPrev = page > 1;
  const hasNext = page < totalPages;

  const activeFiltersCount = [
    searchFromUrl,
    params.get('status'),
    params.get('workType'),
    params.get('billable'),
    params.get('startDate'),
    params.get('endDate'),
    params.get('sort') && params.get('sort') !== 'newest' ? params.get('sort') : ''
  ].filter(Boolean).length;

  const allSelected = timesheets.length > 0 && selectedIds.length === timesheets.length;
  const someSelected = selectedIds.length > 0 && !allSelected;

  const toggleAll = () => {
    if (allSelected) setSelectedIds([]);
    else setSelectedIds(timesheets.map((row) => row._id));
  };

  const toggleOne = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleExport = async () => {
    try {
      const { page: _page, limit: _limit, ...exportParams } = query;
      await downloadTimesheetCsv(
        api,
        '/timesheet',
        exportParams,
        `timesheets_${Date.now()}.csv`,
      );
      toast.success('CSV exported');
    } catch (error) {
      toast.error(error?.message || errorMessage(error));
    }
  };

  const metricCards = useMemo(() => [
    { label: 'Total hours', value: formatHours(analytics.totalHours) },
    { label: 'Total pay', value: formatMoney(analytics.totalPay) },
    { label: 'Average hours', value: formatHours(analytics.avgHours) },
    { label: 'Timesheets', value: String(total) }
  ], [analytics.avgHours, analytics.totalHours, analytics.totalPay, total]);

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
                  <li className="font-medium text-fg-primary">Timesheets</li>
                </ol>
              </nav>

              <header className="mb-4 flex flex-col gap-4 sm:mb-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <h1 className="text-display-xs font-semibold text-fg-primary">Timesheets</h1>
                  <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary sm:mt-2">
                    Review worker time, approve submissions, and open linked progress notes.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {view === 'timesheets' ? (
                    <>
                      <ViewModeToggle value={layout} onChange={setLayout} />
                      <Button
                        type="button"
                        variant="secondary"
                        size="lg"
                        className="cursor-pointer"
                        aria-expanded={showFiltersPanel}
                        aria-controls="timesheet-filters"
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
                        leadingIcon={<RefreshCw className={listQuery.isFetching ? 'animate-spin' : undefined} aria-hidden="true" />}
                        onClick={() => listQuery.refetch()}
                        disabled={listQuery.isFetching}
                      >
                        Refresh
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="lg"
                        className="cursor-pointer"
                        leadingIcon={<Download aria-hidden="true" />}
                        onClick={handleExport}
                      >
                        Export CSV
                      </Button>
                    </>
                  ) : null}
                </div>
              </header>

              <RecordTabs
                label="Timesheet sections"
                tabs={['Timesheets', 'Progress notes']}
                value={view === 'progress-notes' ? 1 : 0}
                onChange={(index) => setView(index === 1 ? 'progress-notes' : 'timesheets')}
              />

              {view === 'timesheets' ? (
                <div className="mt-4 mb-4 flex flex-col gap-3 sm:mb-5 sm:gap-4">
                  <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                    {metricCards.map((card) => (
                      <article
                        key={card.label}
                        className="rounded-sm border border-border-default bg-bg-elevated px-4 py-3"
                      >
                        <p className="text-body-sm text-fg-secondary">{card.label}</p>
                        <p className="mt-1 text-body-md font-medium tabular-nums text-fg-primary">
                          {listQuery.isLoading ? '—' : card.value}
                        </p>
                      </article>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-body-sm tabular-nums text-fg-secondary" aria-live="polite">
                      {listQuery.isLoading
                        ? 'Loading timesheets…'
                        : `${total} timesheet${total === 1 ? '' : 's'}`}
                      {listQuery.isFetching && !listQuery.isLoading ? ' · updating' : ''}
                    </p>
                    {selectedIds.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-body-sm tabular-nums text-fg-secondary">
                          {selectedIds.length} selected
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="cursor-pointer"
                          leadingIcon={<CheckCircle2 aria-hidden="true" />}
                          loading={bulkPreflightLoading}
                          onClick={runBulkApprovePreflight}
                        >
                          Approve
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          destructive
                          className="cursor-pointer"
                          leadingIcon={<XCircle aria-hidden="true" />}
                          onClick={() => setBulkRejectOpen(true)}
                        >
                          Reject
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  {showFiltersPanel ? (
                    <section
                      id="timesheet-filters"
                      className="rounded-sm border border-border-default bg-bg-elevated p-3 sm:p-4"
                      aria-label="Timesheet filters"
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
                          <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Client</span>
                          <Input
                            size="md"
                            value={searchInput}
                            onChange={(event) => setSearchInput(event.target.value)}
                            placeholder="Search client name"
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
                            {STATUS_FILTER_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </FilterSelect>
                        </div>
                        <div className="min-w-[10rem] flex-1 basis-[10rem] sm:max-w-[12rem]">
                          <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Work type</span>
                          <FilterSelect
                            label="Work type"
                            value={params.get('workType') || ''}
                            onChange={(value) => setFilter('workType', value)}
                          >
                            <option value="">All work types</option>
                            {WORK_TYPE_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </FilterSelect>
                        </div>
                        <div className="min-w-[10rem] flex-1 basis-[10rem] sm:max-w-[12rem]">
                          <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Billable</span>
                          <FilterSelect
                            label="Billable"
                            value={params.get('billable') || ''}
                            onChange={(value) => setFilter('billable', value)}
                          >
                            <option value="">All</option>
                            <option value="true">Billable</option>
                            <option value="false">Non-billable</option>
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
                            <option value="status">Status</option>
                            <option value="client">Client name</option>
                            <option value="updated">Recently updated</option>
                          </FilterSelect>
                        </div>
                        <div className="min-w-[12rem] flex-1 basis-[12rem] sm:max-w-[14rem]">
                          <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Start date</span>
                          <DateField
                            size="md"
                            value={parseFilterDateFromApi(params.get('startDate'))}
                            onChange={(date) => setFilter('startDate', formatFilterDateForApi(date))}
                          />
                        </div>
                        <div className="min-w-[12rem] flex-1 basis-[12rem] sm:max-w-[14rem]">
                          <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">End date</span>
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
              ) : (
                <div className="mt-4 mb-4 sm:mb-5">
                  <p className="text-body-sm text-fg-secondary">
                    Review submitted progress notes linked to timesheets.
                  </p>
                </div>
              )}
            </div>

            {view === 'progress-notes' ? (
              <div id="progress-note-reviews" className="min-h-0 flex-1 overflow-y-auto">
                <ProgressNoteReviewQueue />
              </div>
            ) : listQuery.isError ? (
              <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
                <p className="font-medium">Timesheets could not be loaded</p>
                <p className="mt-1 text-body-sm">{errorMessage(listQuery.error)}</p>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  destructive
                  className="mt-3 cursor-pointer"
                  onClick={() => listQuery.refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : layout === 'calendar' ? (
              <SessionCalendar
                month={calendarMonth}
                onMonthChange={setCalendarMonth}
                items={timesheets}
                loading={listQuery.isLoading}
                onSelect={(row) => setDetailRow(row)}
                getTitle={(row) => {
                  const workerName = formatPersonName(workerOf(row));
                  const client = row.clientName || 'Session';
                  return workerName !== '—' ? `${client} · ${workerName}` : client;
                }}
              />
            ) : (
              <Table
                aria-label="Timesheets"
                aria-busy={listQuery.isFetching}
                className="min-w-[68rem]"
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
                        onClick={() => goToPage(page - 1)}
                        disabled={!hasPrev}
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        Previous
                      </button>
                      <span className="min-w-24 text-center text-body-sm tabular-nums text-fg-secondary">
                        Page {page} of {totalPages}
                      </span>
                      <button
                        type="button"
                        className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                        onClick={() => goToPage(page + 1)}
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
                    <TableHead className="w-10 px-3">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        ref={(node) => {
                          if (node) node.indeterminate = someSelected;
                        }}
                        onChange={toggleAll}
                        className="h-4 w-4 cursor-pointer accent-[var(--bg-brand-solid)]"
                        aria-label="Select all timesheets"
                      />
                    </TableHead>
                    <TableHead>Worker</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Session</TableHead>
                    <TableHead className="whitespace-nowrap">Hours</TableHead>
                    <TableHead className="whitespace-nowrap">Breaks</TableHead>
                    <TableHead className="whitespace-nowrap">Pay</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="whitespace-nowrap">Care record</TableHead>
                    <TableHead className="w-[1%] whitespace-nowrap text-left">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="[&>tr:last-child>td]:shadow-none">
                  {listQuery.isLoading
                    ? Array.from({ length: 6 }).map((_, index) => (
                      <TableRow key={index}>
                        <TableCell colSpan={11} className={cellRule}>
                          <div className="h-4 w-2/3 animate-pulse rounded-sm bg-bg-tertiary" />
                        </TableCell>
                      </TableRow>
                    ))
                    : null}

                  {!listQuery.isLoading && timesheets.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={11} className={`h-32 text-center text-fg-secondary ${cellRule}`}>
                        No timesheets match these filters.
                      </TableCell>
                    </TableRow>
                  ) : null}

                  {!listQuery.isLoading
                    ? timesheets.map((row) => {
                      const worker = workerOf(row);
                      const workerName = formatPersonName(worker) || 'Unknown worker';
                      const workType = getWorkTypeInfo(row.workType);
                      const selected = selectedIds.includes(row._id);
                      const canReview = row.status === 'submitted' || row.status === 'pending_review';
                      const canApproveRow =
                        canReview && (row.compliance == null || row.compliance.canApprove);
                      const breaks = breakSummary(row.breaks);
                      return (
                        <TableRow key={row._id}>
                          <TableCell className={`${cellRule} w-10 px-3`}>
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => toggleOne(row._id)}
                              className="h-4 w-4 cursor-pointer accent-[var(--bg-brand-solid)]"
                              aria-label={`Select timesheet for ${workerName}`}
                            />
                          </TableCell>
                          <TableCell className={`${cellRule} max-w-[14rem]`}>
                            <button
                              type="button"
                              className="cursor-pointer text-left text-body-md font-medium text-fg-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                              onClick={() => setDetailRow(row)}
                            >
                              {workerName}
                            </button>
                            {worker?.email ? (
                              <p className="mt-0.5 truncate text-body-sm text-fg-secondary" title={worker.email}>
                                {worker.email}
                              </p>
                            ) : null}
                          </TableCell>
                          <TableCell className={`${cellRule} max-w-[10rem]`}>
                            <p className="truncate text-body-md text-fg-primary" title={row.clientName || undefined}>
                              {row.clientName || '—'}
                            </p>
                            {row.ndisNumber ? (
                              <p className="mt-0.5 truncate text-body-sm text-fg-secondary">
                                NDIS {row.ndisNumber}
                              </p>
                            ) : null}
                          </TableCell>
                          <TableCell className={`${cellRule} whitespace-nowrap`}>
                            <p className="tabular-nums text-body-md text-fg-primary">
                              {formatClockShort(row.clockIn)}
                            </p>
                            <p className="mt-0.5 tabular-nums text-body-sm text-fg-secondary">
                              {row.clockOut ? `Out ${formatClockShort(row.clockOut)}` : 'Still clocked in'}
                            </p>
                          </TableCell>
                          <TableCell className={`${cellRule} whitespace-nowrap tabular-nums text-body-md`}>
                            {formatHours(row.totalHours)}
                          </TableCell>
                          <TableCell className={`${cellRule} whitespace-nowrap tabular-nums text-body-md text-fg-secondary`}>
                            {breaks.label}
                          </TableCell>
                          <TableCell className={`${cellRule} whitespace-nowrap`}>
                            <p className="tabular-nums text-body-md text-fg-primary">
                              {formatMoney(row.totalPay)}
                            </p>
                            <p className="mt-0.5 text-body-sm text-fg-secondary">
                              {row.billable === false ? 'Non-billable' : 'Billable'}
                            </p>
                          </TableCell>
                          <TableCell className={cellRule}>
                            <Badge variant={workType.variant} size="lg">{workType.label}</Badge>
                          </TableCell>
                          <TableCell className={cellRule}>
                            <StatusChip status={row.status} />
                          </TableCell>
                          <TableCell className={cellRule}>
                            <ComplianceIcons compliance={row.compliance} />
                          </TableCell>
                          <TableCell className={`${cellRule} w-[1%] whitespace-nowrap text-left`}>
                            <div className="-ml-3 flex items-center justify-start gap-0.5">
                              <ActionIcon
                                label="View details"
                                onClick={() => setDetailRow(row)}
                                className="text-fg-brand hover:bg-bg-brand-subtle"
                              >
                                <Eye className="h-4 w-4" aria-hidden="true" />
                              </ActionIcon>
                              {canReview ? (
                                <>
                                  <ActionIcon
                                    label={canApproveRow ? 'Approve' : (canForceApprove ? 'Force approve' : 'Approve')}
                                    disabled={
                                      (!canApproveRow && !canForceApprove)
                                      || (approveMutation.isPending
                                        && approveMutation.variables?.id === row._id)
                                    }
                                    onClick={() => requestApprove(row)}
                                    className="text-fg-success hover:bg-bg-success-subtle"
                                  >
                                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                  </ActionIcon>
                                  <ActionIcon
                                    label="Reject"
                                    onClick={() => {
                                      setRejectTarget(row);
                                      setRejectReason('');
                                    }}
                                    className="text-fg-error hover:bg-bg-error-subtle"
                                  >
                                    <XCircle className="h-4 w-4" aria-hidden="true" />
                                  </ActionIcon>
                                </>
                              ) : null}
                              <ActionIcon
                                label="Notes"
                                onClick={() => setProgressNoteDrawer({ open: true, timesheet: row })}
                                className="text-fg-primary hover:bg-bg-secondary"
                              >
                                <FileText className="h-4 w-4" aria-hidden="true" />
                              </ActionIcon>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                    : null}
                </TableBody>
              </Table>
            )}
          </div>
        </main>
      </div>

      <FormDrawer
        open={Boolean(detailRow)}
        onOpenChange={(open) => {
          if (!open) setDetailRow(null);
        }}
        title="Timesheet details"
        description={
          detailRow
            ? `${formatPersonName(workerOf(detailRow)) || 'Worker'} · ${detailRow.clientName || 'No client'}`
            : undefined
        }
        onClose={() => setDetailRow(null)}
        footer={(
          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
            <Button type="button" variant="secondary" size="lg" className="w-full cursor-pointer" onClick={() => setDetailRow(null)}>
              Close
            </Button>
            {detailRow
            && (detailRow.status === 'submitted' || detailRow.status === 'pending_review')
            && (detailRow.compliance == null || detailRow.compliance.canApprove || canForceApprove) ? (
              <Button
                type="button"
                variant="primary"
                size="lg"
                className="w-full cursor-pointer"
                loading={approveMutation.isPending}
                onClick={() => {
                  requestApprove(detailRow);
                  if (detailRow.compliance == null || detailRow.compliance.canApprove) {
                    setDetailRow(null);
                  }
                }}
              >
                {detailRow.compliance == null || detailRow.compliance.canApprove
                  ? 'Approve'
                  : 'Force approve…'}
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full cursor-pointer"
                onClick={() => {
                  if (!detailRow) return;
                  setProgressNoteDrawer({ open: true, timesheet: detailRow });
                }}
              >
                Open notes
              </Button>
            )}
            {detailRow && (detailRow.status === 'submitted' || detailRow.status === 'pending_review') ? (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                destructive
                className="w-full cursor-pointer sm:col-span-2"
                onClick={() => {
                  setRejectTarget(detailRow);
                  setRejectReason('');
                  setDetailRow(null);
                }}
              >
                Reject
              </Button>
            ) : null}
          </div>
        )}
      >
        {detailRow ? (
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip status={detailRow.status} />
              <Badge variant={getWorkTypeInfo(detailRow.workType).variant} size="lg">
                {getWorkTypeInfo(detailRow.workType).label}
              </Badge>
              <Badge variant={detailRow.billable === false ? 'gray' : 'brand'} size="lg">
                {detailRow.billable === false ? 'Non-billable' : 'Billable'}
              </Badge>
              <ComplianceIcons compliance={detailRow.compliance} />
            </div>

            <DrawerSection
              title="Approval readiness"
              hint="Same gates used for single and bulk approve."
            >
              <ComplianceChecklist compliance={detailRow.compliance} />
            </DrawerSection>

            {(detailRow.status === 'returned' && (detailRow.returnReason || detailRow.rejectionReason))
            || (detailRow.status === 'rejected' && detailRow.rejectionReason) ? (
              <DrawerSection
                title={detailRow.status === 'returned' ? 'Returned for revision' : 'Rejection reason'}
              >
                <p className="whitespace-pre-wrap text-body-sm text-fg-primary">
                  {detailRow.returnReason || detailRow.rejectionReason}
                </p>
              </DrawerSection>
            ) : null}

            <DrawerSection title="Session">
              <RecordRows
                compact
                rows={[
                  ['Worker', formatPersonName(workerOf(detailRow)) || '—'],
                  ['Email', workerOf(detailRow)?.email || '—'],
                  ['Client', detailRow.clientName || '—'],
                  ['NDIS number', detailRow.ndisNumber || '—'],
                  ['Clock in', formatWhen(detailRow.clockIn, true)],
                  ['Clock out', detailRow.clockOut ? formatWhen(detailRow.clockOut, true) : 'Still active'],
                  ['Hours', formatHours(detailRow.totalHours)],
                  ['Breaks', breakSummary(detailRow.breaks).label],
                  ['Hourly rate', detailRow.hourlyRate != null ? formatMoney(detailRow.hourlyRate) : '—'],
                  ['Total pay', formatMoney(detailRow.totalPay)],
                  ['Support category', detailRow.supportCategory || '—'],
                  ['Support item', detailRow.supportItemCode || '—'],
                  ['Location', detailRow.location?.address || '—'],
                  ['Created', formatWhen(detailRow.createdAt, true)],
                  detailRow.participantAcknowledgement?.signedAt
                    ? [
                      'Acknowledged',
                      `${formatWhen(detailRow.participantAcknowledgement.signedAt, true)}${
                        detailRow.participantAcknowledgement.method
                          ? ` · ${detailRow.participantAcknowledgement.method}`
                          : ''
                      }${
                        detailRow.participantAcknowledgement.signerName
                          ? ` · ${detailRow.participantAcknowledgement.signerName}`
                          : ''
                      }`,
                    ]
                    : ['Acknowledged', 'Not yet'],
                  detailRow.approvedAt ? ['Approved at', formatWhen(detailRow.approvedAt, true)] : null,
                  detailRow.complianceSnapshot?.policyVersion
                    ? ['Policy at approve', `v${detailRow.complianceSnapshot.policyVersion}`]
                    : null,
                  detailRow.notes ? ['Worker notes', detailRow.notes] : null,
                ]}
              />
            </DrawerSection>

            <DrawerSection
              title="Breaks"
              hint={
                detailRow.breaks?.length
                  ? `${detailRow.breaks.length} recorded`
                  : 'None recorded'
              }
            >
              {detailRow.breaks?.length ? (
                <ul className="flex flex-col gap-2">
                  {detailRow.breaks.map((item, index) => (
                    <li
                      key={item._id || index}
                      className="rounded-sm border border-border-default bg-bg-secondary px-3 py-2"
                    >
                      <p className="text-body-md text-fg-primary">
                        {formatWhen(item.startTime, true)}
                        {' → '}
                        {item.endTime ? formatWhen(item.endTime, true) : 'Open'}
                      </p>
                      <p className="mt-0.5 text-body-sm text-fg-secondary">
                        {[
                          item.duration != null ? `${item.duration} min` : null,
                          item.reason || null,
                        ].filter(Boolean).join(' · ') || 'Break'}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body-sm text-fg-secondary">No breaks on this timesheet.</p>
              )}
            </DrawerSection>
          </div>
        ) : null}
      </FormDrawer>

      <FormDialog
        open={Boolean(forceTarget)}
        onOpenChange={(open) => {
          if (!open && !approveMutation.isPending) {
            setForceTarget(null);
            setForceReason('');
          }
        }}
        title="Force-approve without locked note"
        description="Use only when a note cannot be obtained in time. A written reason is required and audited."
        onClose={() => {
          if (!approveMutation.isPending) {
            setForceTarget(null);
            setForceReason('');
          }
        }}
        closeDisabled={approveMutation.isPending}
        footer={(
          <div className="flex w-full flex-col gap-3 sm:ml-auto sm:w-auto sm:flex-row">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="cursor-pointer"
              disabled={approveMutation.isPending}
              onClick={() => {
                setForceTarget(null);
                setForceReason('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="cursor-pointer"
              loading={approveMutation.isPending}
              disabled={forceReason.trim().length < 8}
              onClick={() => {
                approveMutation.mutate(
                  {
                    id: forceTarget._id,
                    forceWithoutNote: true,
                    forceReason: forceReason.trim(),
                  },
                  { onSuccess: () => setDetailRow(null) },
                );
              }}
            >
              Force approve
            </Button>
          </div>
        )}
      >
        <label className="block">
          <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Reason</span>
          <textarea
            value={forceReason}
            onChange={(event) => setForceReason(event.target.value)}
            rows={4}
            className="w-full rounded-sm border border-border-default bg-bg-primary px-3 py-2 text-body-sm text-fg-primary hover:border-border-strong focus-visible:border-border-brand focus-visible:outline-none"
            placeholder="Why is a locked note unavailable?"
          />
        </label>
      </FormDialog>

      <FormDialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open && !rejectMutation.isPending) {
            setRejectTarget(null);
            setRejectReason('');
            setRejectPermanent(false);
          }
        }}
        title={rejectPermanent ? 'Reject timesheet permanently' : 'Return timesheet to worker'}
        description={
          rejectPermanent
            ? 'The timesheet will be closed as rejected and cannot be resubmitted.'
            : 'By default, this returns the timesheet to the worker for edits. A reason is required.'
        }
        onClose={() => {
          if (!rejectMutation.isPending) {
            setRejectTarget(null);
            setRejectReason('');
            setRejectPermanent(false);
          }
        }}
        closeDisabled={rejectMutation.isPending}
        footer={(
          <div className="flex w-full flex-col gap-3 sm:ml-auto sm:w-auto sm:flex-row">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="cursor-pointer"
              disabled={rejectMutation.isPending}
              onClick={() => {
                setRejectTarget(null);
                setRejectReason('');
                setRejectPermanent(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              destructive
              className="cursor-pointer"
              loading={rejectMutation.isPending}
              disabled={!rejectReason.trim()}
              onClick={() =>
                rejectMutation.mutate({
                  id: rejectTarget._id,
                  rejectionReason: rejectReason.trim(),
                  permanentReject: rejectPermanent,
                })
              }
            >
              {rejectPermanent ? 'Reject permanently' : 'Return to worker'}
            </Button>
          </div>
        )}
      >
        <div className="mb-4 flex items-start gap-2">
          <Checkbox
            id="reject-permanent"
            checked={rejectPermanent}
            onCheckedChange={(checked) => setRejectPermanent(checked === true)}
            disabled={rejectMutation.isPending}
          />
          <label htmlFor="reject-permanent" className="cursor-pointer text-body-sm text-fg-primary">
            Close permanently (rejected)
          </label>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Reason</span>
          <textarea
            value={rejectReason}
            onChange={(event) => setRejectReason(event.target.value)}
            rows={4}
            className="w-full rounded-sm border border-border-default bg-bg-primary px-3 py-2 text-body-sm text-fg-primary hover:border-border-strong focus-visible:border-border-brand focus-visible:outline-none"
            placeholder="Explain what needs to change"
          />
        </label>
      </FormDialog>

      <BulkPreflightModal
        open={bulkPreflightOpen}
        onOpenChange={setBulkPreflightOpen}
        preflight={bulkPreflightData}
        loading={bulkPreflightLoading}
        onConfirm={confirmBulkApprove}
        onCancel={() => {
          if (!bulkPreflightLoading) {
            setBulkPreflightOpen(false);
            setBulkPreflightData(null);
          }
        }}
      />

      <FormDialog
        open={bulkRejectOpen}
        onOpenChange={(open) => {
          if (!open && !bulkRejectMutation.isPending) {
            setBulkRejectOpen(false);
            setBulkRejectReason('');
          }
        }}
        title="Reject selected timesheets"
        description={`${selectedIds.length} timesheet${selectedIds.length === 1 ? '' : 's'} will be rejected.`}
        onClose={() => {
          if (!bulkRejectMutation.isPending) {
            setBulkRejectOpen(false);
            setBulkRejectReason('');
          }
        }}
        closeDisabled={bulkRejectMutation.isPending}
        footer={(
          <div className="flex w-full flex-col gap-3 sm:ml-auto sm:w-auto sm:flex-row">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="cursor-pointer"
              disabled={bulkRejectMutation.isPending}
              onClick={() => {
                setBulkRejectOpen(false);
                setBulkRejectReason('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              destructive
              className="cursor-pointer"
              loading={bulkRejectMutation.isPending}
              disabled={!bulkRejectReason.trim()}
              onClick={() =>
                bulkRejectMutation.mutate({
                  timesheetIds: selectedIds,
                  rejectionReason: bulkRejectReason.trim()
                })
              }
            >
              Reject selected
            </Button>
          </div>
        )}
      >
        <label className="block">
          <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Reason</span>
          <textarea
            value={bulkRejectReason}
            onChange={(event) => setBulkRejectReason(event.target.value)}
            rows={4}
            className="w-full rounded-sm border border-border-default bg-bg-primary px-3 py-2 text-body-sm text-fg-primary hover:border-border-strong focus-visible:border-border-brand focus-visible:outline-none"
            placeholder="Shared rejection reason for the selected timesheets"
          />
        </label>
      </FormDialog>

      <ProgressNoteDrawer
        open={progressNoteDrawer.open}
        onClose={() => setProgressNoteDrawer({ open: false, timesheet: null })}
        selectedTimesheet={progressNoteDrawer.timesheet}
        timesheet={progressNoteDrawer.timesheet}
      />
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

export default ViewAllTimesheets;
