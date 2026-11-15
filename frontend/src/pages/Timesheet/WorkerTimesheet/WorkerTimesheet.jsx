import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { startOfMonth } from 'date-fns';
import toast from 'react-hot-toast';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Clock,
  DollarSign,
  Download,
  Eye,
  FileText,
  Filter,
  History,
  Loader2,
  MapPin,
  MoreVertical,
  PauseCircle,
  Pencil,
  Play,
  Plus,
  Send,
  Square,
  Timer,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import ProgressNoteDrawer from '../../../components/ProgressNote/WorkerProgressNote/ProgressNoteDrawer';
import ComplianceIcons from '../../../components/careRecord/ComplianceIcons';
import ComplianceChecklist from '../../../components/careRecord/ComplianceChecklist';
import DrawerSection from '../../../components/careRecord/DrawerSection';
import StatusChip from '../../../components/careRecord/StatusChip';
import ViewModeToggle from '../../../components/careRecord/ViewModeToggle';
import SessionCalendar from '../../../components/careRecord/SessionCalendar';
import TimesheetandNoteAuditLog from '../../../components/NoteTimesheetAuditLog/TimesheetandNoteAuditLog';
import { StatusBanner } from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives';
import { RecordRows } from '../../../components/admin/RecordCard';
import api from '../../../api/axios';
import { downloadTimesheetCsv, monthDateBounds } from '../../../utils/exportCsv';
import DashboardSidebar from '../../../components/workerDashboard/components/DashboardSidebar/DashboardSidebar';
import WorkerNavbar from '../../../components/Navbar/WorkerNavbar';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button/button';
import { Checkbox } from '../../../components/ui/checkbox';
import { FormDialog, FormDrawer } from '../../../components/ui/dialog';
import DateField from '../../../components/ui/fields/DateField';
import { CurrencyField, TextField, TimeField } from '../../../components/ui/fields';
import RichTextField from '../../../components/ui/rich-text/RichTextField';
import {
  SelectContentV2,
  SelectItem,
  SelectTriggerV2,
  SelectV2,
  SelectValue,
} from '../../../components/ui/select/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table';
import {
  clientSortTimesheets,
  combineDateAndTime,
  computeAnalytics,
  formatFilterDateForApi,
  formatPersonName,
  formatStatusLabel,
  getDatePart,
  getStatusBadgeVariant,
  getTimePart,
  getWorkTypeInfo,
  isClockOutAfterClockIn,
  mapSortParam,
  parseFilterDateFromApi,
  STATUS_FILTER_OPTIONS,
  WORK_TYPE_OPTIONS,
} from './timesheetHelpers';

const sanitizeNotesHtml = (html) => {
  if (!html) return '';
  const temp = document.createElement('div');
  temp.innerHTML = html;
  temp.querySelectorAll('script').forEach((node) => node.remove());
  temp.querySelectorAll('*').forEach((element) => {
    ['onclick', 'onload', 'onerror', 'onmouseover', 'onfocus', 'onblur'].forEach((attr) => {
      element.removeAttribute(attr);
    });
  });
  return temp.innerHTML;
};

/**
 * Clock block for FormDrawer: full-width stacked Date (lg) + Time (lg selects).
 * Avoids cramped side-by-side date/time rows inside the drawer.
 */
function DateTimeFields({
  dateId,
  timeId,
  label,
  value,
  onChange,
  optional = false,
  error = false,
  helperText = '',
  className = '',
}) {
  const dateValue = getDatePart(value);
  const timeValue = value ? getTimePart(value) : '';
  const timeDisabled = optional && !dateValue;
  const helperId = helperText ? `${timeId || dateId}-helper` : undefined;

  return (
    <fieldset
      className={['min-w-0 w-full border-0 p-0', className].filter(Boolean).join(' ')}
      aria-invalid={error || undefined}
      aria-describedby={helperId}
    >
      <legend className="mb-3 float-none w-full px-0 text-body-sm font-medium text-fg-primary">
        {label}
        {optional ? (
          <span className="font-normal text-fg-tertiary"> (optional)</span>
        ) : (
          <span className="text-fg-error" aria-hidden="true"> *</span>
        )}
      </legend>
      <div className="flex w-full flex-col gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={dateId} className="text-body-sm font-medium text-fg-primary">
            Date
          </label>
          <DateField
            id={dateId}
            size="lg"
            value={dateValue}
            error={error}
            onChange={(nextDate) => {
              if (!nextDate) {
                onChange(null);
                return;
              }
              onChange(combineDateAndTime(nextDate, timeValue || '09:00'));
            }}
          />
        </div>
        <TimeField
          id={timeId}
          label="Time"
          className="min-w-0 w-full"
          value={timeValue || (timeDisabled ? '' : '09:00')}
          disabled={timeDisabled}
          error={error}
          onChange={(nextTime) => {
            if (!nextTime) {
              if (optional) onChange(null);
              return;
            }
            const base = dateValue || new Date();
            onChange(combineDateAndTime(base, nextTime));
          }}
        />
      </div>
      {helperText ? (
        <p
          id={helperId}
          className={`mt-2 text-body-sm ${error ? 'text-fg-error' : 'text-fg-secondary'}`}
          role={error ? 'alert' : undefined}
        >
          {helperText}
        </p>
      ) : null}
    </fieldset>
  );
}

function FormSection({ title, children }) {
  return (
    <section className="flex flex-col gap-4 border-t border-border-default pt-5 first:border-t-0 first:pt-0">
      {title ? (
        <h3 className="text-body-md font-semibold text-fg-primary">{title}</h3>
      ) : null}
      {children}
    </section>
  );
}

function FilterSelect({ label, value, onValueChange, children, allLabel = 'All' }) {
  const selectValue = value || '__all__';
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <p className="text-body-sm font-medium text-fg-primary">{label}</p>
      <SelectV2
        value={selectValue}
        onValueChange={(next) => onValueChange(next === '__all__' ? '' : next)}
      >
        <SelectTriggerV2 size="lg" className="w-full bg-bg-secondary">
          <SelectValue placeholder={allLabel} />
        </SelectTriggerV2>
        <SelectContentV2>
          <SelectItem value="__all__">{allLabel}</SelectItem>
          {children}
        </SelectContentV2>
      </SelectV2>
    </div>
  );
}

function WorkTypeSelect({ label, value, onValueChange }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <p className="text-body-sm font-medium text-fg-primary">{label}</p>
      <SelectV2 value={value} onValueChange={onValueChange}>
        <SelectTriggerV2 size="lg" className="w-full bg-bg-secondary">
          <SelectValue placeholder="Select work type" />
        </SelectTriggerV2>
        <SelectContentV2>
          {WORK_TYPE_OPTIONS.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContentV2>
      </SelectV2>
    </div>
  );
}

function SortableHead({ label, field, sort, onSort }) {
  const active = sort.field === field;
  return (
    <TableHead>
      <button
        type="button"
        onClick={() => onSort(field)}
        className="inline-flex cursor-pointer items-center gap-1 font-medium text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
      >
        {label}
        {active ? (
          sort.direction === 'asc' ? (
            <ArrowUp className="h-4 w-4 text-fg-tertiary" aria-hidden="true" />
          ) : (
            <ArrowDown className="h-4 w-4 text-fg-tertiary" aria-hidden="true" />
          )
        ) : null}
      </button>
    </TableHead>
  );
}

function TimesheetActionsMenu({ timesheet, isOpen, onToggle, onClose, onAction }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handlePointer = (event) => {
      if (ref.current && !ref.current.contains(event.target)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('touchstart', handlePointer);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('touchstart', handlePointer);
    };
  }, [isOpen, onClose]);

  const items = [
    { key: 'view', label: 'View details', icon: Eye, show: true },
    {
      key: 'activity',
      label: 'Activity history',
      icon: History,
      show: true,
    },
    {
      key: 'submit',
      label: 'Submit for approval',
      icon: Send,
      show: timesheet?.status === 'draft',
    },
    {
      key: 'edit',
      label: 'Edit',
      icon: Pencil,
      show: timesheet?.status === 'draft',
    },
    {
      key: 'break',
      label: 'Add break',
      icon: PauseCircle,
      show: timesheet?.status === 'draft',
    },
    {
      key: 'progress',
      label: 'Progress note',
      icon: FileText,
      show: ['draft', 'submitted', 'rejected', 'pending_review', 'approved'].includes(timesheet?.status),
    },
    {
      key: 'delete',
      label: 'Delete',
      icon: Trash2,
      show: timesheet?.status !== 'approved',
      destructive: true,
    },
  ].filter((item) => item.show);

  return (
    <div className="relative" ref={ref}>
      <Button
        type="button"
        variant="tertiary"
        size="sm"
        className="cursor-pointer px-2"
        aria-label="Row actions"
        aria-expanded={isOpen}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
      >
        <MoreVertical className="h-4 w-4" aria-hidden="true" />
      </Button>
      {isOpen ? (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-1 min-w-[12rem] rounded-md border border-border-default bg-bg-elevated py-1 shadow-md"
        >
          {items.map(({ key, label, icon: Icon, destructive }) => (
            <button
              key={key}
              type="button"
              role="menuitem"
              className={[
                'flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-body-sm',
                destructive ? 'text-fg-error hover:bg-bg-error-subtle' : 'text-fg-primary hover:bg-bg-secondary-hover',
              ].join(' ')}
              onClick={(event) => {
                event.stopPropagation();
                onAction(key);
                onClose();
              }}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const WorkerTimesheet = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [timesheets, setTimesheets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [analytics, setAnalytics] = useState({
    totalHours: 0,
    totalPay: 0,
    avgHours: 0,
    statusBreakdown: {},
  });
  const [pagination, setPagination] = useState({
    current: 1,
    pages: 1,
    total: 0,
    limit: 10,
  });

  const [filters, setFilters] = useState({
    status: '',
    clientName: '',
    startDate: '',
    endDate: '',
    workType: '',
  });
  const [sort, setSort] = useState({ field: 'clockIn', direction: 'desc' });
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [layout, setLayout] = useState('list');
  const [calendarMonth, setCalendarMonth] = useState(() => startOfMonth(new Date()));

  const [activeTimesheet, setActiveTimesheet] = useState(null);
  const [openClockInModal, setOpenClockInModal] = useState(false);
  const [openClockOutModal, setOpenClockOutModal] = useState(false);
  const [openTimesheetModal, setOpenTimesheetModal] = useState(false);
  const [openDeleteDialog, setOpenDeleteDialog] = useState(false);
  const [openDetailModal, setOpenDetailModal] = useState(false);
  const [selectedTimesheet, setSelectedTimesheet] = useState(null);
  const [actionMenuId, setActionMenuId] = useState(null);
  const [activityLogs, setActivityLogs] = useState([]);
  const [activityCompliance, setActivityCompliance] = useState(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [detailFocusActivity, setDetailFocusActivity] = useState(false);
  const activitySectionRef = useRef(null);

  const [clockInData, setClockInData] = useState({
    clientId: '',
    clientName: '',
    jobId: '',
    supportCategory: '',
    workType: 'support',
    location: { address: '' },
    clockIn: null,
  });
  const [supportClients, setSupportClients] = useState([]);
  const [clockOutData, setClockOutData] = useState({
    notes: '',
    breaks: [],
    clockOut: null,
  });
  const [timesheetForm, setTimesheetForm] = useState({
    clientName: '',
    clockIn: new Date(),
    clockOut: null,
    workType: 'support',
    notes: '',
    hourlyRate: 25,
    billable: true,
  });

  const [breakForm, setBreakForm] = useState({
    startAt: null,
    endAt: null,
    reason: '',
  });
  const [openBreakModal, setOpenBreakModal] = useState(false);
  const [savingTimesheet, setSavingTimesheet] = useState(false);
  const [openProgressDrawer, setOpenProgressDrawer] = useState(false);
  const deepLinkHandled = useRef(false);

  const fetchTimesheetActivity = useCallback(async (timesheetId) => {
    if (!timesheetId) return;
    setActivityLoading(true);
    try {
      const { data } = await api.get(`/timesheet/${timesheetId}/activity`, {
        params: { limit: 20 },
      });
      setActivityLogs(data?.data?.logs || []);
      setActivityCompliance(data?.data?.compliance || null);
    } catch (error) {
      console.error('Error loading activity:', error);
      setActivityLogs([]);
      showNotification(
        error?.response?.data?.message || 'Could not load activity history',
        'error',
      );
    } finally {
      setActivityLoading(false);
    }
  }, []);

  const activityFetchedForRef = useRef(null);

  const openTimesheetDetail = useCallback((timesheet, { focusActivity = false } = {}) => {
    setSelectedTimesheet(timesheet);
    setDetailFocusActivity(focusActivity);
    setActivityLogs([]);
    activityFetchedForRef.current = null;
    // Use list compliance immediately; defer audit trail so drawer paints first.
    setActivityCompliance(timesheet?.compliance || null);
    setOpenDetailModal(true);
  }, []);

  useEffect(() => {
    if (!openDetailModal || !selectedTimesheet?._id) return undefined;
    if (activityFetchedForRef.current === String(selectedTimesheet._id)) return undefined;
    const delay = detailFocusActivity ? 0 : 350;
    setActivityLoading(true);
    const timer = window.setTimeout(() => {
      activityFetchedForRef.current = String(selectedTimesheet._id);
      fetchTimesheetActivity(selectedTimesheet._id);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [
    openDetailModal,
    selectedTimesheet?._id,
    detailFocusActivity,
    fetchTimesheetActivity,
  ]);

  useEffect(() => {
    if (deepLinkHandled.current || loading || !timesheets.length) return;
    const timesheetId = searchParams.get('timesheetId');
    const intent = searchParams.get('intent');
    if (!timesheetId) return;

    const match = timesheets.find((row) => String(row._id) === String(timesheetId));
    if (!match) return;

    deepLinkHandled.current = true;
    setSelectedTimesheet(match);
    if (intent === 'progress-notes') {
      setOpenProgressDrawer(true);
    } else if (intent === 'activity') {
      openTimesheetDetail(match, { focusActivity: true });
    } else {
      openTimesheetDetail(match, { focusActivity: false });
    }

    const next = new URLSearchParams(searchParams);
    next.delete('timesheetId');
    next.delete('noteId');
    next.delete('intent');
    setSearchParams(next, { replace: true });
  }, [loading, timesheets, searchParams, setSearchParams, openTimesheetDetail]);

  useEffect(() => {
    if (!openDetailModal || !detailFocusActivity || activityLoading) return undefined;
    const timer = window.setTimeout(() => {
      activitySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [openDetailModal, detailFocusActivity, activityLoading, activityLogs.length]);

  const [currentTime, setCurrentTime] = useState(new Date());

  const billableId = useId();

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const cacheKey = 'worker-support-clients-v1';
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          setSupportClients(parsed);
          return undefined; // session-scoped; avoid StrictMode/remount refetch chatter
        }
      } catch {
        /* ignore bad cache */
      }
    }
    (async () => {
      try {
        const response = await api.get('/timesheet/support-clients');
        if (!cancelled && response.data?.success) {
          const clients = response.data.data?.clients || [];
          setSupportClients(clients);
          sessionStorage.setItem(cacheKey, JSON.stringify(clients));
        }
      } catch {
        if (!cancelled) setSupportClients([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => {
      if (mq.matches) setShowFiltersPanel(true);
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const showNotification = useCallback((message, severity = 'info') => {
    if (severity === 'success') toast.success(message);
    else if (severity === 'error') toast.error(message);
    else toast(message);
  }, []);

  const fetchTimesheets = async () => {
    setLoading(true);
    try {
      const params = {
        page: pagination.current,
        limit: pagination.limit,
        ...filters,
      };
      if (layout === 'calendar') {
        const bounds = monthDateBounds(calendarMonth);
        params.startDate = bounds.startDate;
        params.endDate = bounds.endDate;
        params.page = 1;
        params.limit = 500;
        params.sort = 'date-asc';
      } else {
        const mappedSort = mapSortParam(sort.field, sort.direction);
        if (mappedSort) params.sort = mappedSort;
      }

      const response = await api.get('/timesheet/my-timesheets', { params });

      let fetchedTimesheets = response?.data?.data?.timesheets || [];
      if (layout !== 'calendar') {
        const mappedSort = mapSortParam(sort.field, sort.direction);
        if (!mappedSort && sort.field) {
          fetchedTimesheets = clientSortTimesheets(fetchedTimesheets, sort.field, sort.direction);
        }
      }
      const serverAnalytics = response?.data?.data?.analytics;

      setTimesheets(fetchedTimesheets);
      setAnalytics(serverAnalytics || computeAnalytics(fetchedTimesheets));
      setPagination(response?.data?.data?.pagination || pagination);
    } catch (error) {
      console.error('Error fetching timesheets:', error);
      showNotification('Error fetching timesheets', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchActiveTimesheet = async () => {
    try {
      const response = await api.get('/timesheet/active');
      setActiveTimesheet(response?.data?.activeTimesheet || null);
    } catch (error) {
      console.error('Error fetching active timesheet:', error);
      setActiveTimesheet(null);
    }
  };

  useEffect(() => {
    fetchTimesheets();
    fetchActiveTimesheet();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- match prior fetch triggers
  }, [pagination.current, filters, sort, layout, calendarMonth]);

  const handleExportCsv = async () => {
    try {
      const exportParams = { ...filters };
      if (layout === 'calendar') {
        const bounds = monthDateBounds(calendarMonth);
        exportParams.startDate = bounds.startDate;
        exportParams.endDate = bounds.endDate;
      }
      const mappedSort = mapSortParam(sort.field, sort.direction);
      if (mappedSort) exportParams.sort = mappedSort;
      await downloadTimesheetCsv(
        api,
        '/timesheet/my-timesheets',
        exportParams,
        `my-timesheets_${Date.now()}.csv`,
      );
      toast.success('CSV exported');
    } catch (error) {
      toast.error(error?.message || 'Export failed');
    }
  };

  const handleFilterChange = (name, value) => {
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  const applyFilters = () => {
    setPagination((prev) => ({ ...prev, current: 1 }));
    setShowFiltersPanel(false);
  };

  const resetFilters = () => {
    setFilters({
      status: '',
      clientName: '',
      startDate: '',
      endDate: '',
      workType: '',
    });
    setSort({ field: 'clockIn', direction: 'desc' });
    setPagination((prev) => ({ ...prev, current: 1 }));
    setShowFiltersPanel(false);
  };

  const handleSort = (field) => {
    if (sort.field === field) {
      setSort((prev) => ({
        field,
        direction: prev.direction === 'asc' ? 'desc' : 'asc',
      }));
    } else {
      setSort({ field, direction: 'desc' });
    }
  };

  const handleClockIn = async () => {
    try {
      const payload = {
        workType: clockInData.workType,
        location: clockInData.location,
        ...(clockInData.clientId ? { clientId: clockInData.clientId } : {}),
        ...(clockInData.jobId ? { jobId: clockInData.jobId } : {}),
        ...(clockInData.supportCategory ? { supportCategory: clockInData.supportCategory } : {}),
        ...(clockInData.clientName && !clockInData.clientId
          ? { clientName: clockInData.clientName }
          : {}),
      };
      if (clockInData.clockIn) payload.clockIn = new Date(clockInData.clockIn);
      await api.post('/timesheet/clock-in', payload);
      setOpenClockInModal(false);
      setClockInData({
        clientId: '',
        clientName: '',
        jobId: '',
        supportCategory: '',
        workType: 'support',
        location: { address: '' },
        clockIn: null,
      });
      fetchActiveTimesheet();
      fetchTimesheets();
      showNotification('Clocked in successfully!', 'success');
    } catch (error) {
      console.error('Error clocking in:', error);
      showNotification('Error clocking in', 'error');
    }
  };

  const handleClockOut = async () => {
    if (!activeTimesheet) return;
    try {
      const payload = { ...clockOutData, timesheetId: activeTimesheet._id };
      if (!payload.clockOut) delete payload.clockOut;
      else payload.clockOut = new Date(payload.clockOut);
      const { data } = await api.post('/timesheet/clock-out', payload);
      setOpenClockOutModal(false);
      setClockOutData({ notes: '', breaks: [], clockOut: null });
      fetchActiveTimesheet();
      fetchTimesheets();
      const clockedOut = data?.timesheet || {
        ...activeTimesheet,
        clockOut: payload.clockOut || new Date(),
      };
      setSelectedTimesheet(clockedOut);
      setOpenProgressDrawer(true);
      showNotification('Shift ended — write a progress note', 'success');
    } catch (error) {
      console.error('Error clocking out:', error);
      showNotification('Error clocking out', 'error');
    }
  };

  const handleSubmitTimesheet = async (timesheetId, timesheetRow = null) => {
    const row = timesheetRow
      || timesheets.find((t) => String(t._id) === String(timesheetId))
      || selectedTimesheet;
    if (row && !row.clockOut) {
      showNotification('Clock out before submitting for approval', 'error');
      return;
    }
    try {
      await api.patch(`/timesheet/${timesheetId}/submit`);
      fetchTimesheets();
      if (openDetailModal && String(selectedTimesheet?._id) === String(timesheetId)) {
        fetchTimesheetActivity(timesheetId);
      }
      showNotification('Timesheet submitted for approval', 'success');
    } catch (error) {
      console.error('Error submitting timesheet:', error);
      showNotification(
        error?.response?.data?.message || 'Error submitting timesheet',
        'error',
      );
    }
  };

  const clockRangeInvalid = Boolean(
    timesheetForm.clockIn
    && timesheetForm.clockOut
    && !isClockOutAfterClockIn(timesheetForm.clockIn, timesheetForm.clockOut),
  );

  const breakRangeInvalid = Boolean(
    breakForm.startAt
    && breakForm.endAt
    && !isClockOutAfterClockIn(breakForm.startAt, breakForm.endAt),
  );

  const breakOutsideSession = (() => {
    if (!selectedTimesheet || !breakForm.startAt || !breakForm.endAt || breakRangeInvalid) {
      return '';
    }
    const sessionStart = selectedTimesheet.clockIn
      ? new Date(selectedTimesheet.clockIn)
      : null;
    const sessionEnd = selectedTimesheet.clockOut
      ? new Date(selectedTimesheet.clockOut)
      : null;
    const start = new Date(breakForm.startAt);
    const end = new Date(breakForm.endAt);
    if (sessionStart && start < sessionStart) {
      return 'Break must start at or after clock in';
    }
    if (
      sessionEnd
      && sessionStart
      && sessionEnd.getTime() > sessionStart.getTime()
      && end > sessionEnd
    ) {
      return 'Break must end at or before clock out';
    }
    return '';
  })();

  const breakFormInvalid = breakRangeInvalid || Boolean(breakOutsideSession);
  const breakEndHelperText = breakRangeInvalid
    ? 'Break end must be after break start'
    : (breakOutsideSession || 'Suggested default is 30 minutes after start');

  const handleSaveTimesheet = async () => {
    if (!timesheetForm.clockIn) {
      showNotification('Clock-in date and time are required', 'error');
      return;
    }
    if (clockRangeInvalid) {
      showNotification('Clock out must be after clock in', 'error');
      return;
    }
    try {
      setSavingTimesheet(true);
      const payload = {
        clientName: timesheetForm.clientName || '',
        workType: timesheetForm.workType || 'support',
        notes: timesheetForm.notes || '',
        hourlyRate: timesheetForm.hourlyRate,
        billable: Boolean(timesheetForm.billable),
        clockIn: timesheetForm.clockIn ? new Date(timesheetForm.clockIn) : new Date(),
        clockOut: timesheetForm.clockOut ? new Date(timesheetForm.clockOut) : null,
      };

      if (timesheetForm._id) {
        await api.put(`/timesheet/${timesheetForm._id}`, payload);
        showNotification('Timesheet updated', 'success');
      } else {
        await api.post('/timesheet', payload);
        showNotification('Timesheet created', 'success');
      }

      setOpenTimesheetModal(false);
      fetchTimesheets();
    } catch (error) {
      console.error('Save timesheet failed:', error);
      showNotification(
        error?.response?.data?.message || 'Failed to save timesheet',
        'error',
      );
    } finally {
      setSavingTimesheet(false);
    }
  };

  const handleDeleteTimesheet = async () => {
    if (!selectedTimesheet) return;
    try {
      await api.delete(`/timesheet/${selectedTimesheet._id}`);
      setOpenDeleteDialog(false);
      setSelectedTimesheet(null);
      fetchTimesheets();
      showNotification('Timesheet deleted successfully', 'success');
    } catch (error) {
      console.error('Error deleting timesheet:', error);
      showNotification('Error deleting timesheet', 'error');
    }
  };

  const handleAddBreak = async () => {
    if (!selectedTimesheet || !breakForm.startAt || !breakForm.endAt) {
      showNotification('Break start and end are required', 'error');
      return;
    }
    if (breakRangeInvalid) {
      showNotification('Break end must be after break start', 'error');
      return;
    }
    if (breakOutsideSession) {
      showNotification(breakOutsideSession, 'error');
      return;
    }
    try {
      const { data } = await api.post(`/timesheet/${selectedTimesheet._id}/breaks`, {
        startTime: breakForm.startAt,
        endTime: breakForm.endAt,
        reason: breakForm.reason || '',
      });
      setOpenBreakModal(false);
      setBreakForm({ startAt: null, endAt: null, reason: '' });
      if (data?.timesheet) {
        setSelectedTimesheet(data.timesheet);
      }
      fetchTimesheets();
      showNotification('Break added successfully', 'success');
    } catch (error) {
      console.error('Error adding break:', error);
      showNotification(
        error?.response?.data?.message || 'Error adding break',
        'error',
      );
    }
  };

  const handleRemoveBreak = async (breakId) => {
    if (!selectedTimesheet?._id || !breakId) return;
    try {
      const { data } = await api.delete(
        `/timesheet/${selectedTimesheet._id}/breaks/${breakId}`,
      );
      if (data?.timesheet) {
        setSelectedTimesheet(data.timesheet);
      } else {
        setSelectedTimesheet((prev) => ({
          ...prev,
          breaks: (prev.breaks || []).filter((item) => String(item._id) !== String(breakId)),
        }));
      }
      fetchTimesheets();
      showNotification('Break removed', 'success');
    } catch (error) {
      console.error('Error removing break:', error);
      showNotification(
        error?.response?.data?.message || 'Error removing break',
        'error',
      );
    }
  };

  const getElapsedTime = () => {
    if (!activeTimesheet) return '0h 0m';
    const start = new Date(activeTimesheet.clockIn);
    const elapsed = Math.floor((currentTime - start) / 1000 / 60);
    const hours = Math.floor(elapsed / 60);
    const minutes = elapsed % 60;
    return `${hours}h ${minutes}m`;
  };

  const getActiveFiltersCount = () => Object.values(filters).filter(Boolean).length;

  const openNewEntryModal = () => {
    if (activeTimesheet) {
      showNotification('Complete ongoing shift to add a new entry', 'warning');
      return;
    }
    setTimesheetForm({
      _id: undefined,
      clientName: '',
      clockIn: new Date(),
      clockOut: null,
      workType: 'support',
      notes: '',
      hourlyRate: 25,
      billable: true,
    });
    setOpenTimesheetModal(true);
  };

  const handleRowAction = (actionKey, timesheet) => {
    setSelectedTimesheet(timesheet);
    switch (actionKey) {
      case 'view':
        openTimesheetDetail(timesheet, { focusActivity: false });
        break;
      case 'activity':
        openTimesheetDetail(timesheet, { focusActivity: true });
        break;
      case 'submit':
        handleSubmitTimesheet(timesheet._id, timesheet);
        break;
      case 'edit':
        setTimesheetForm({
          ...timesheet,
          clockIn: new Date(timesheet.clockIn),
          clockOut: timesheet.clockOut ? new Date(timesheet.clockOut) : null,
        });
        setOpenTimesheetModal(true);
        break;
      case 'break': {
        const base = timesheet.clockIn ? new Date(timesheet.clockIn) : new Date();
        const suggestedEnd = new Date(base.getTime() + 30 * 60 * 1000);
        setBreakForm({
          startAt: base,
          endAt: suggestedEnd,
          reason: '',
        });
        setOpenBreakModal(true);
        break;
      }
      case 'progress':
        setOpenProgressDrawer(true);
        break;
      case 'delete':
        setOpenDeleteDialog(true);
        break;
      default:
        break;
    }
  };

  const dialogFooter = (cancelLabel, onCancel, submitLabel, onSubmit, { disabled, loading, destructive } = {}) => (
    <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
      <Button
        type="button"
        variant="secondary"
        size="lg"
        className="w-full cursor-pointer"
        onClick={onCancel}
        disabled={loading}
      >
        {cancelLabel}
      </Button>
      <Button
        type="button"
        variant="primary"
        size="lg"
        destructive={destructive}
        className="w-full cursor-pointer"
        onClick={onSubmit}
        disabled={disabled || loading}
        loading={loading}
      >
        {submitLabel}
      </Button>
    </div>
  );

  const statusEntries = Object.entries(analytics.statusBreakdown || {});

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <DashboardSidebar reserveSpace={false} />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-y-auto px-4 pb-10 pt-6 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--worker-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--worker-sidebar-width,280px))]">
          <div className="flex min-h-0 flex-1 flex-col gap-6">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 max-w-2xl">
                <h1 className="text-display-xs font-semibold text-fg-primary">Timesheets</h1>
                <p className="mt-2 text-body-sm text-fg-secondary">
                  Track hours, earnings, and submit entries for approval.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ViewModeToggle value={layout} onChange={setLayout} />
                {activeTimesheet ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    className="cursor-pointer"
                    onClick={() => setOpenClockOutModal(true)}
                  >
                    <Square className="h-4 w-4" aria-hidden="true" />
                    Clock out
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    className="cursor-pointer"
                    onClick={() => setOpenClockInModal(true)}
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Clock in
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  className="cursor-pointer"
                  onClick={() => setShowFiltersPanel((prev) => !prev)}
                >
                  <Filter className="h-4 w-4" aria-hidden="true" />
                  Filters
                  {getActiveFiltersCount() > 0 ? (
                    <Badge variant="brand" size="sm" className="ml-1">
                      {getActiveFiltersCount()}
                    </Badge>
                  ) : null}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  className="cursor-pointer"
                  leadingIcon={<Download aria-hidden="true" />}
                  onClick={handleExportCsv}
                >
                  Export CSV
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  className="cursor-pointer"
                  disabled={Boolean(activeTimesheet)}
                  onClick={openNewEntryModal}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  New entry
                </Button>
              </div>
            </header>

            {(() => {
              const draftsMissingClockOut = timesheets.filter(
                (t) => t.status === 'draft' && !t.clockOut && String(t._id) !== String(activeTimesheet?._id),
              ).length;
              if (!draftsMissingClockOut) return null;
              return (
                <StatusBanner variant="warning" title="Drafts need clock out">
                  {draftsMissingClockOut} draft {draftsMissingClockOut === 1 ? 'entry is' : 'entries are'} still
                  open. Clock out before submitting for approval.
                </StatusBanner>
              );
            })()}

            {activeTimesheet ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-border-warning bg-bg-warning-subtle px-4 py-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-fg-error opacity-60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-fg-error" />
                  </span>
                  <span className="text-body-sm font-semibold text-fg-error">Active</span>
                  <span className="text-fg-tertiary" aria-hidden="true">
                    ·
                  </span>
                  <span className="truncate text-body-md font-medium text-fg-primary">
                    {activeTimesheet.clientName}
                  </span>
                  <Badge variant={getWorkTypeInfo(activeTimesheet.workType).variant} size="lg" fill="outline">
                    {getWorkTypeInfo(activeTimesheet.workType).label}
                  </Badge>
                  {activeTimesheet.location?.address ? (
                    <span className="flex max-w-xs items-center gap-1 truncate text-body-sm text-fg-secondary">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {activeTimesheet.location.address}
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-3">
                  <span className="hidden text-body-sm text-fg-secondary sm:inline">
                    {dayjs(activeTimesheet.clockIn).format('MMM D, h:mm A')}
                  </span>
                  <Badge variant="error" size="lg">
                    {getElapsedTime()}
                  </Badge>
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <section className="rounded-sm border border-border-default bg-bg-elevated px-4 py-4">
                <div className="flex items-start gap-3">
                  <Timer className="mt-0.5 h-5 w-5 text-fg-brand" aria-hidden="true" />
                  <div>
                    <p className="text-body-sm text-fg-secondary">Total hours</p>
                    <p className="mt-1 text-body-md font-semibold tabular-nums text-fg-primary">
                      {analytics.totalHours?.toFixed(1) || '0.0'}
                    </p>
                  </div>
                </div>
              </section>
              <section className="rounded-sm border border-border-default bg-bg-elevated px-4 py-4">
                <div className="flex items-start gap-3">
                  <DollarSign className="mt-0.5 h-5 w-5 text-fg-brand" aria-hidden="true" />
                  <div>
                    <p className="text-body-sm text-fg-secondary">Total earnings</p>
                    <p className="mt-1 text-body-md font-semibold tabular-nums text-fg-primary">
                      ${analytics.totalPay?.toFixed(0) || '0'}
                    </p>
                  </div>
                </div>
              </section>
              <section className="rounded-sm border border-border-default bg-bg-elevated px-4 py-4">
                <div className="flex items-start gap-3">
                  <TrendingUp className="mt-0.5 h-5 w-5 text-fg-brand" aria-hidden="true" />
                  <div>
                    <p className="text-body-sm text-fg-secondary">Avg hours / day</p>
                    <p className="mt-1 text-body-md font-semibold tabular-nums text-fg-primary">
                      {analytics.avgHours?.toFixed(1) || '0.0'}
                    </p>
                  </div>
                </div>
              </section>
              <section className="rounded-sm border border-border-default bg-bg-elevated px-4 py-4">
                <p className="text-body-sm font-medium text-fg-secondary">Status overview</p>
                {statusEntries.length ? (
                  <ul className="mt-3 flex flex-col gap-2">
                    {statusEntries.map(([status, count]) => (
                      <li key={status} className="flex items-center justify-between gap-2">
                        <Badge variant={getStatusBadgeVariant(status)} size="lg" fill="outline">
                          {formatStatusLabel(status)}
                        </Badge>
                        <span className="text-body-md font-semibold tabular-nums text-fg-primary">{count}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-body-sm text-fg-tertiary">No entries in this view</p>
                )}
              </section>
            </div>

            {showFiltersPanel ? (
              <section className="rounded-sm border border-border-default bg-bg-elevated p-4">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-body-md font-semibold text-fg-primary">
                    <Filter className="h-4 w-4" aria-hidden="true" />
                    Filters
                  </h2>
                  <Button
                    type="button"
                    variant="tertiary"
                    size="sm"
                    className="cursor-pointer px-2"
                    aria-label="Close filters"
                    onClick={() => setShowFiltersPanel(false)}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <FilterSelect
                    label="Status"
                    value={filters.status}
                    onValueChange={(value) => handleFilterChange('status', value)}
                    allLabel="All statuses"
                  >
                    {STATUS_FILTER_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </FilterSelect>
                  <FilterSelect
                    label="Work type"
                    value={filters.workType}
                    onValueChange={(value) => handleFilterChange('workType', value)}
                    allLabel="All types"
                  >
                    {WORK_TYPE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </FilterSelect>
                  <TextField
                    label="Client name"
                    value={filters.clientName}
                    onChange={(e) => handleFilterChange('clientName', e.target.value)}
                    placeholder="Search client"
                  />
                  <div className="flex flex-col gap-1.5">
                    <p className="text-body-sm font-medium text-fg-primary">Start date</p>
                    <DateField
                      value={parseFilterDateFromApi(filters.startDate)}
                      onChange={(date) => handleFilterChange('startDate', formatFilterDateForApi(date))}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <p className="text-body-sm font-medium text-fg-primary">End date</p>
                    <DateField
                      value={parseFilterDateFromApi(filters.endDate)}
                      onChange={(date) => handleFilterChange('endDate', formatFilterDateForApi(date))}
                    />
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <Button type="button" variant="secondary" size="lg" className="cursor-pointer" onClick={resetFilters}>
                    Reset
                  </Button>
                  <Button type="button" variant="primary" size="lg" className="cursor-pointer" onClick={applyFilters}>
                    Apply
                  </Button>
                </div>
              </section>
            ) : null}

            <div className="relative flex min-h-0 flex-1 flex-col">
              {layout === 'calendar' ? (
                <SessionCalendar
                  month={calendarMonth}
                  onMonthChange={setCalendarMonth}
                  items={timesheets}
                  loading={loading}
                  onSelect={(row) => openTimesheetDetail(row)}
                  getTitle={(row) => row.clientName || 'Session'}
                />
              ) : (
              <>
              <Table
                aria-label="Timesheets"
                className="min-w-[960px]"
                containerClassName="min-h-0 flex-1"
                footer={
                  timesheets.length > 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                      <p className="text-body-sm text-fg-secondary">
                        Showing {(pagination.current - 1) * pagination.limit + 1} to{' '}
                        {Math.min(pagination.current * pagination.limit, pagination.total)} of {pagination.total} entries
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                          onClick={() => setPagination((prev) => ({ ...prev, current: prev.current - 1 }))}
                          disabled={pagination.current <= 1}
                        >
                          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                          Previous
                        </button>
                        <span className="min-w-24 text-center text-body-sm tabular-nums text-fg-secondary">
                          Page {pagination.current} of {pagination.pages || 1}
                        </span>
                        <button
                          type="button"
                          className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                          onClick={() => setPagination((prev) => ({ ...prev, current: prev.current + 1 }))}
                          disabled={pagination.current >= (pagination.pages || 1)}
                        >
                          Next
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ) : null
                }
              >
                <TableHeader>
                  <TableRow>
                    <SortableHead label="Date & time" field="clockIn" sort={sort} onSort={handleSort} />
                    <TableHead>Client</TableHead>
                    <SortableHead label="Work type" field="workType" sort={sort} onSort={handleSort} />
                    <SortableHead label="Hours" field="totalHours" sort={sort} onSort={handleSort} />
                    <SortableHead label="Earnings" field="totalPay" sort={sort} onSort={handleSort} />
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    Array.from({ length: 5 }).map((_, index) => (
                      <TableRow key={`sk-${index}`}>
                        {Array.from({ length: 7 }).map((__, cellIndex) => (
                          <TableCell key={cellIndex}>
                            <div className="h-4 animate-pulse rounded-sm bg-bg-tertiary" />
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  ) : timesheets.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-12 text-center">
                        <Clock className="mx-auto h-10 w-10 text-fg-tertiary" aria-hidden="true" />
                        <p className="mt-3 text-body-md font-medium text-fg-secondary">No timesheets found</p>
                        <p className="mt-1 text-body-sm text-fg-tertiary">
                          Clock in or create a new entry to get started.
                        </p>
                        <Button
                          type="button"
                          variant="primary"
                          size="lg"
                          className="mt-4 cursor-pointer"
                          onClick={openNewEntryModal}
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          New entry
                        </Button>
                      </TableCell>
                    </TableRow>
                  ) : (
                    timesheets.map((timesheet) => {
                      const workType = getWorkTypeInfo(timesheet.workType);
                      const notes = Array.isArray(timesheet.progressNotes)
                        ? timesheet.progressNotes
                        : [];
                      const hasSubmittedNote = notes.some((n) =>
                        ['submitted', 'reviewed', 'approved'].includes(n.status),
                      );
                      const compliance = timesheet.compliance;
                      const needsNoteBadge = compliance
                        ? !compliance.hasLockedNote
                        : Boolean(timesheet.clockOut) && !hasSubmittedNote;
                      return (
                        <TableRow
                          key={timesheet._id}
                          className="cursor-pointer"
                          onClick={() => openTimesheetDetail(timesheet)}
                        >
                          <TableCell>
                            <p className="text-body-sm font-medium text-fg-primary">
                              {dayjs(timesheet.clockIn).format('MMM D, YYYY')}
                            </p>
                            <p className="text-body-sm text-fg-secondary">
                              {dayjs(timesheet.clockIn).format('h:mm A')} –{' '}
                              {timesheet.clockOut ? dayjs(timesheet.clockOut).format('h:mm A') : 'Active'}
                            </p>
                            {timesheet.location?.address ? (
                              <p className="mt-1 flex max-w-[14rem] items-center gap-1 truncate text-body-sm text-fg-tertiary">
                                <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                                {timesheet.location.address}
                              </p>
                            ) : null}
                          </TableCell>
                          <TableCell>
                            <p className="text-body-md font-medium text-fg-primary">{timesheet.clientName}</p>
                            {timesheet.billable === false ? (
                              <p className="mt-1 text-body-sm text-fg-tertiary">Non-billable</p>
                            ) : null}
                          </TableCell>
                          <TableCell>
                            <Badge variant={workType.variant} size="lg" fill="outline">
                              {workType.label}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              {!timesheet.clockOut ? (
                                <Badge variant="error" size="lg">
                                  Active
                                </Badge>
                              ) : (
                                <span className="text-body-md tabular-nums text-fg-primary">
                                  {Number(timesheet.totalHours || 0).toFixed(1)} hrs
                                </span>
                              )}
                              {timesheet.breaks?.length > 0 ? (
                                <span className="text-body-sm text-fg-tertiary">
                                  {timesheet.breaks.length} break(s)
                                </span>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="text-body-md font-medium tabular-nums text-fg-brand">
                              ${Number(timesheet.totalPay || 0).toFixed(2)}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col items-start gap-1.5">
                              <Badge variant={getStatusBadgeVariant(timesheet.status)} size="lg">
                                {formatStatusLabel(timesheet.status)}
                              </Badge>
                              {compliance ? (
                                <ComplianceIcons compliance={compliance} />
                              ) : null}
                              {needsNoteBadge ? (
                                <Badge variant="warning" size="lg" fill="outline">
                                  Note needed
                                </Badge>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <TimesheetActionsMenu
                              timesheet={timesheet}
                              isOpen={actionMenuId === timesheet._id}
                              onToggle={() => setActionMenuId((prev) => (prev === timesheet._id ? null : timesheet._id))}
                              onClose={() => setActionMenuId(null)}
                              onAction={(key) => handleRowAction(key, timesheet)}
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
              {loading ? (
                <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center py-2" aria-hidden="true">
                  <Loader2 className="h-5 w-5 animate-spin text-fg-brand" />
                </div>
              ) : null}
              </>
              )}
            </div>
          </div>
        </main>
      </div>

      <ProgressNoteDrawer
        open={openProgressDrawer}
        onClose={() => setOpenProgressDrawer(false)}
        selectedTimesheet={selectedTimesheet}
        timesheet={selectedTimesheet}
      />

      <FormDialog
        open={openClockInModal}
        onOpenChange={(next) => { if (!next) setOpenClockInModal(false); }}
        title="Clock in"
        description="Start tracking time for a client session."
        footer={dialogFooter('Cancel', () => setOpenClockInModal(false), 'Start clock', handleClockIn, {
          disabled: !clockInData.workType || (!clockInData.clientId && !clockInData.clientName.trim()),
        })}
      >
        <div className="flex flex-col gap-4">
          {supportClients.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <label className="text-body-sm font-medium text-fg-primary">Client</label>
              <SelectV2
                value={clockInData.clientId || undefined}
                onValueChange={(value) => {
                  const selected = supportClients.find((c) => String(c.clientId) === String(value));
                  setClockInData({
                    ...clockInData,
                    clientId: value,
                    clientName: selected?.clientName || '',
                    jobId: selected?.jobId ? String(selected.jobId) : '',
                    supportCategory: selected?.supportCategory || '',
                  });
                }}
              >
                <SelectTriggerV2 className="w-full">
                  <SelectValue placeholder="Select a client you support" />
                </SelectTriggerV2>
                <SelectContentV2>
                  {supportClients.map((client) => (
                    <SelectItem key={String(client.clientId)} value={String(client.clientId)}>
                      {client.clientName}
                      {client.ndisNumber ? ` · NDIS ${client.ndisNumber}` : ''}
                    </SelectItem>
                  ))}
                </SelectContentV2>
              </SelectV2>
            </div>
          ) : (
            <TextField
              label="Client name"
              value={clockInData.clientName}
              onChange={(e) => setClockInData({ ...clockInData, clientName: e.target.value, clientId: '' })}
              placeholder="Enter client name (link a job to pick clients)"
            />
          )}
          <WorkTypeSelect
            label="Work type"
            value={clockInData.workType}
            onValueChange={(value) => setClockInData({ ...clockInData, workType: value })}
          />
          <TextField
            label="Location"
            value={clockInData.location.address}
            onChange={(e) =>
              setClockInData({
                ...clockInData,
                location: { ...clockInData.location, address: e.target.value },
              })
            }
            placeholder="Work location (optional)"
          />
        </div>
      </FormDialog>

      <FormDialog
        open={openClockOutModal}
        onOpenChange={(next) => { if (!next) setOpenClockOutModal(false); }}
        title="Clock out"
        description="End your active session and optionally add notes."
        footer={dialogFooter('Cancel', () => setOpenClockOutModal(false), 'Clock out', handleClockOut, {
          destructive: true,
        })}
        banner={
          activeTimesheet ? (
            <div className="border-b border-border-default bg-bg-secondary px-4 py-3 sm:px-6">
              <p className="text-body-sm text-fg-secondary">Currently working</p>
              <p className="mt-1 text-body-md font-semibold text-fg-primary">
                {activeTimesheet.clientName} · {getWorkTypeInfo(activeTimesheet.workType).label}
              </p>
              <p className="mt-1 text-body-sm text-fg-secondary">
                Started {dayjs(activeTimesheet.clockIn).format('h:mm A')} · Duration {getElapsedTime()}
              </p>
            </div>
          ) : null
        }
      >
        <RichTextField
          id="clock-out-notes"
          label="Session notes"
          placeholder="Notes about this session…"
          value={clockOutData.notes || ''}
          onChange={(content) => setClockOutData({ ...clockOutData, notes: content })}
          maxLength={1000}
          editorClassName="[&_.ql-editor]:min-h-28"
        />
      </FormDialog>

      <FormDrawer
        open={openTimesheetModal}
        onOpenChange={(next) => { if (!next) setOpenTimesheetModal(false); }}
        title={timesheetForm._id ? 'Edit timesheet' : 'New timesheet entry'}
        description="Record clock times, rate, and notes."
        onClose={() => setOpenTimesheetModal(false)}
        footer={dialogFooter('Cancel', () => setOpenTimesheetModal(false), timesheetForm._id ? 'Save changes' : 'Create entry', handleSaveTimesheet, {
          disabled: !timesheetForm.workType || !timesheetForm.clockIn || clockRangeInvalid,
          loading: savingTimesheet,
        })}
      >
        <div className="flex flex-col gap-6">
          <FormSection title="Session">
            <TextField
              label="Client name"
              value={timesheetForm.clientName}
              onChange={(e) => setTimesheetForm({ ...timesheetForm, clientName: e.target.value })}
              placeholder="Client name"
              inputClassName="bg-bg-secondary focus-within:bg-bg-primary"
            />
            <div className="flex flex-col gap-5">
              <DateTimeFields
                dateId="timesheet-clock-in-date"
                timeId="timesheet-clock-in-time"
                label="Clock in"
                value={timesheetForm.clockIn}
                onChange={(next) => setTimesheetForm({ ...timesheetForm, clockIn: next })}
              />
              <DateTimeFields
                dateId="timesheet-clock-out-date"
                timeId="timesheet-clock-out-time"
                label="Clock out"
                value={timesheetForm.clockOut}
                optional
                error={clockRangeInvalid}
                helperText={
                  clockRangeInvalid
                    ? 'Clock out must be after clock in'
                    : ''
                }
                onChange={(next) => setTimesheetForm({ ...timesheetForm, clockOut: next })}
              />
            </div>
          </FormSection>

          <FormSection title="Billing">
            <div className="flex flex-col gap-4">
              <WorkTypeSelect
                label="Work type"
                value={timesheetForm.workType}
                onValueChange={(value) => setTimesheetForm({ ...timesheetForm, workType: value })}
              />
              <CurrencyField
                label="Hourly rate"
                min={0}
                step={0.01}
                value={timesheetForm.hourlyRate}
                onChange={(e) => setTimesheetForm({ ...timesheetForm, hourlyRate: Number(e.target.value) })}
                inputClassName="bg-bg-secondary focus-within:bg-bg-primary"
              />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id={billableId}
                checked={timesheetForm.billable}
                onCheckedChange={(checked) =>
                  setTimesheetForm({ ...timesheetForm, billable: checked === true })
                }
              />
              <label htmlFor={billableId} className="cursor-pointer text-body-sm text-fg-primary">
                Include in billable hours
              </label>
            </div>
          </FormSection>

          <FormSection title="Notes">
            <RichTextField
              id="timesheet-notes"
              placeholder="Optional notes about this entry…"
              value={timesheetForm.notes || ''}
              onChange={(content) => setTimesheetForm({ ...timesheetForm, notes: content })}
              maxLength={1000}
              editorClassName="[&_.ql-editor]:min-h-28"
            />
          </FormSection>
        </div>
      </FormDrawer>

      <FormDrawer
        open={openBreakModal}
        onOpenChange={(next) => { if (!next) setOpenBreakModal(false); }}
        title="Add break"
        description="Record a break during this draft timesheet."
        onClose={() => setOpenBreakModal(false)}
        footer={dialogFooter('Cancel', () => setOpenBreakModal(false), 'Add break', handleAddBreak, {
          disabled: !breakForm.startAt || !breakForm.endAt || breakFormInvalid,
        })}
      >
        <div className="flex flex-col gap-6">
          <FormSection title="Break window">
            <div className="flex flex-col gap-5">
              <DateTimeFields
                dateId="break-start-date"
                timeId="break-start-time"
                label="Start"
                value={breakForm.startAt}
                onChange={(next) => setBreakForm({ ...breakForm, startAt: next })}
              />
              <DateTimeFields
                dateId="break-end-date"
                timeId="break-end-time"
                label="End"
                value={breakForm.endAt}
                error={breakFormInvalid}
                helperText={breakEndHelperText}
                onChange={(next) => setBreakForm({ ...breakForm, endAt: next })}
              />
            </div>
          </FormSection>
          <FormSection title="Details">
            <TextField
              label="Reason"
              value={breakForm.reason}
              onChange={(e) => setBreakForm({ ...breakForm, reason: e.target.value })}
              placeholder="Optional reason"
              inputClassName="bg-bg-secondary focus-within:bg-bg-primary"
            />
          </FormSection>
        </div>
      </FormDrawer>

      <FormDialog
        open={openDeleteDialog}
        onOpenChange={(next) => { if (!next) setOpenDeleteDialog(false); }}
        title="Delete timesheet"
        description="This action cannot be undone."
        footer={dialogFooter('Cancel', () => setOpenDeleteDialog(false), 'Delete', handleDeleteTimesheet, {
          destructive: true,
        })}
      >
        {selectedTimesheet ? (
          <div className="rounded-sm border border-border-default bg-bg-secondary px-4 py-3 text-body-sm text-fg-primary">
            <p>
              <span className="font-medium">Client:</span> {selectedTimesheet.clientName}
            </p>
            <p className="mt-1">
              <span className="font-medium">Date:</span>{' '}
              {dayjs(selectedTimesheet.clockIn).format('MMM D, YYYY')}
            </p>
            <p className="mt-1">
              <span className="font-medium">Hours:</span>{' '}
              {Number(selectedTimesheet.totalHours || 0).toFixed(1)}
            </p>
          </div>
        ) : null}
      </FormDialog>

      <FormDrawer
        open={openDetailModal}
        onOpenChange={(next) => {
          if (!next) {
            setOpenDetailModal(false);
            setDetailFocusActivity(false);
            setActivityLogs([]);
            setActivityCompliance(null);
          }
        }}
        title="Timesheet details"
        description={
          selectedTimesheet
            ? `${selectedTimesheet.clientName || 'Session'} · ${dayjs(selectedTimesheet.clockIn).format('MMM D, YYYY')}`
            : 'Session summary, compliance, and activity history.'
        }
        onClose={() => {
          setOpenDetailModal(false);
          setDetailFocusActivity(false);
        }}
        footer={
          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full cursor-pointer"
              onClick={() => {
                setOpenDetailModal(false);
                setDetailFocusActivity(false);
              }}
            >
              Close
            </Button>
            {selectedTimesheet?.status === 'draft' ? (
              <Button
                type="button"
                variant="primary"
                size="lg"
                className="w-full cursor-pointer"
                disabled={!selectedTimesheet.clockOut}
                onClick={() => {
                  handleSubmitTimesheet(selectedTimesheet._id, selectedTimesheet);
                  setOpenDetailModal(false);
                }}
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                Submit for approval
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full cursor-pointer"
                onClick={() => {
                  setOpenDetailModal(false);
                  setOpenProgressDrawer(true);
                }}
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                Progress notes
              </Button>
            )}
          </div>
        }
      >
        {selectedTimesheet ? (
          <div className="flex flex-col gap-6">
            {!selectedTimesheet.clockOut && selectedTimesheet.status === 'draft' ? (
              <StatusBanner variant="warning" title="Still clocked in">
                Add a clock-out time before submitting this timesheet for approval.
              </StatusBanner>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <StatusChip status={selectedTimesheet.status} />
              <Badge
                variant={getWorkTypeInfo(selectedTimesheet.workType).variant}
                size="lg"
              >
                {getWorkTypeInfo(selectedTimesheet.workType).label}
              </Badge>
              <Badge
                variant={selectedTimesheet.billable === false ? 'gray' : 'brand'}
                size="lg"
              >
                {selectedTimesheet.billable === false ? 'Non-billable' : 'Billable'}
              </Badge>
              {(activityCompliance || selectedTimesheet.compliance) ? (
                <ComplianceIcons compliance={activityCompliance || selectedTimesheet.compliance} />
              ) : null}
            </div>

            <DrawerSection
              title="Care-record readiness"
              hint="What admin needs before this session can be approved."
            >
              <ComplianceChecklist
                compliance={activityCompliance || selectedTimesheet.compliance}
              />
            </DrawerSection>

            {selectedTimesheet.status === 'returned' && (selectedTimesheet.returnReason || selectedTimesheet.rejectionReason) ? (
              <DrawerSection title="Returned for revision">
                <p className="whitespace-pre-wrap rounded-sm border border-border-warning bg-bg-warning-subtle px-3 py-2.5 text-body-sm text-fg-primary">
                  {selectedTimesheet.returnReason || selectedTimesheet.rejectionReason}
                </p>
              </DrawerSection>
            ) : null}

            {selectedTimesheet.status === 'rejected' && selectedTimesheet.rejectionReason ? (
              <DrawerSection title="Rejection reason">
                <p className="whitespace-pre-wrap rounded-sm border border-border-error bg-bg-error-subtle px-3 py-2.5 text-body-sm text-fg-primary">
                  {selectedTimesheet.rejectionReason}
                </p>
              </DrawerSection>
            ) : null}

            <DrawerSection title="Session">
              <RecordRows
                compact
                rows={[
                  ['Client', selectedTimesheet.clientName || '—'],
                  ['Date', dayjs(selectedTimesheet.clockIn).format('dddd, MMMM D, YYYY')],
                  [
                    'Time',
                    `${dayjs(selectedTimesheet.clockIn).format('h:mm A')} – ${
                      selectedTimesheet.clockOut
                        ? dayjs(selectedTimesheet.clockOut).format('h:mm A')
                        : 'Active'
                    }`,
                  ],
                  ['Total hours', `${Number(selectedTimesheet.totalHours || 0).toFixed(1)} hrs`],
                  ['Hourly rate', `$${Number(selectedTimesheet.hourlyRate || 0).toFixed(2)}`],
                  ['Earnings', `$${Number(selectedTimesheet.totalPay || 0).toFixed(2)}`],
                  selectedTimesheet.location?.address
                    ? ['Location', selectedTimesheet.location.address]
                    : null,
                  formatPersonName(selectedTimesheet.approvedBy)
                    ? ['Approved by', formatPersonName(selectedTimesheet.approvedBy)]
                    : null,
                  selectedTimesheet.approvedAt
                    ? ['Approved at', dayjs(selectedTimesheet.approvedAt).format('MMM D, YYYY h:mm A')]
                    : null,
                  activityCompliance?.progressNoteCount != null
                    ? [
                      'Progress notes',
                      `${activityCompliance.submittedProgressNoteCount || 0} locked / ${activityCompliance.progressNoteCount} total`,
                    ]
                    : null,
                ]}
              />
            </DrawerSection>

            {selectedTimesheet.breaks?.length > 0 ? (
              <DrawerSection
                title="Breaks"
                hint={`${selectedTimesheet.breaks.length} recorded`}
              >
                <ul className="mt-3 flex flex-col gap-2">
                  {selectedTimesheet.breaks.map((breakItem, index) => (
                    <li
                      key={breakItem._id || index}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border-default px-3 py-2"
                    >
                      <div>
                        <p className="text-body-sm text-fg-primary">
                          {dayjs(breakItem.startTime || breakItem.startAt).format('h:mm A')} –{' '}
                          {dayjs(breakItem.endTime || breakItem.endAt).format('h:mm A')}
                        </p>
                        {breakItem.reason ? (
                          <p className="text-body-sm text-fg-secondary">{breakItem.reason}</p>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="gray" size="lg" fill="outline">
                          {breakItem.duration != null ? `${breakItem.duration} min` : 'Break'}
                        </Badge>
                        {selectedTimesheet.status === 'draft' && breakItem._id ? (
                          <Button
                            type="button"
                            variant="tertiary"
                            size="sm"
                            className="cursor-pointer text-fg-error hover:bg-bg-error-subtle"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleRemoveBreak(breakItem._id);
                            }}
                          >
                            Remove
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </DrawerSection>
            ) : null}

            {selectedTimesheet.notes ? (
              <DrawerSection title="Worker notes">
                <div
                  className="text-body-sm text-fg-primary [&_a]:text-fg-brand [&_li]:mt-1 [&_ol]:mt-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mt-2 [&_p:first-child]:mt-0 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5"
                  dangerouslySetInnerHTML={{ __html: sanitizeNotesHtml(selectedTimesheet.notes) }}
                />
              </DrawerSection>
            ) : null}

            <div ref={activitySectionRef} className="scroll-mt-4">
              <DrawerSection
                title="Activity history"
                actions={(
                  <Button
                    type="button"
                    variant="tertiary"
                    size="sm"
                    className="cursor-pointer"
                    disabled={activityLoading}
                    onClick={() => {
                      activityFetchedForRef.current = null;
                      fetchTimesheetActivity(selectedTimesheet._id);
                    }}
                  >
                    {activityLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <History className="h-4 w-4" aria-hidden="true" />
                    )}
                    Refresh
                  </Button>
                )}
              >
                {activityLoading && activityLogs.length === 0 ? (
                  <p className="text-body-sm text-fg-secondary">Loading activity…</p>
                ) : (
                  <TimesheetandNoteAuditLog
                    auditLogs={activityLogs}
                    emptyLabel="No timesheet or progress-note activity recorded yet."
                  />
                )}
              </DrawerSection>
            </div>
          </div>
        ) : null}
      </FormDrawer>
    </>
  );
};

export default WorkerTimesheet;
