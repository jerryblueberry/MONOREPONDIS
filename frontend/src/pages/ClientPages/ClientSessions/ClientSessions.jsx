import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { format, startOfMonth } from 'date-fns';
import toast from 'react-hot-toast';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Home,
  ListFilter,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import ClientSidebar from '../../../components/ClientComponents/ClientSidebar/ClientSidebar';
import WorkerNavbar from '../../../components/Navbar/WorkerNavbar';
import { filterSelectClass, RecordRows } from '../../../components/admin/RecordCard';
import ProgressNoteDrawer from '../../../components/ProgressNote/WorkerProgressNote/ProgressNoteDrawer';
import StatusChip from '../../../components/careRecord/StatusChip';
import ComplianceChecklist from '../../../components/careRecord/ComplianceChecklist';
import DrawerSection from '../../../components/careRecord/DrawerSection';
import ViewModeToggle from '../../../components/careRecord/ViewModeToggle';
import SessionCalendar from '../../../components/careRecord/SessionCalendar';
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
  TableRow,
} from '../../../components/ui/table';
import api from '../../../api/axios';
import { downloadBlob, downloadTimesheetCsv, monthDateBounds } from '../../../utils/exportCsv';
import {
  STATUS_FILTER_OPTIONS,
  WORK_TYPE_OPTIONS,
  formatFilterDateForApi,
  formatPersonName,
  formatStatusLabel,
  getStatusBadgeVariant,
  getWorkTypeInfo,
  parseFilterDateFromApi,
} from '../../Timesheet/WorkerTimesheet/timesheetHelpers';

const cellRule = 'shadow-[inset_0_-1px_0_var(--border-default)]';

const CLIENT_STATUS_OPTIONS = STATUS_FILTER_OPTIONS.filter(
  (option) => !['draft', 'returned', 'rejected'].includes(option.value),
);

function buildSessionTimeline(row) {
  const hasLockedNote = Boolean(
    row.compliance?.hasLockedNote
    || (Array.isArray(row.progressNotes)
      && row.progressNotes.some((n) =>
        ['submitted', 'reviewed', 'approved'].includes(n.status),
      )),
  );
  const acknowledged = Boolean(row.participantAcknowledgement?.signedAt);
  const openCorrection = (row.progressNotes || []).some((n) =>
    (n.correctionRequests || []).some((c) => c.status === 'open'),
  );
  const history = Array.isArray(row.statusHistory) ? row.statusHistory : [];

  return [
    {
      key: 'session',
      label: formatStatusLabel(row.status),
      done: true,
      detail: row.clockIn ? dayjs(row.clockIn).format('D MMM YYYY') : null,
    },
    {
      key: 'note',
      label: hasLockedNote ? 'Note on file' : 'Note pending',
      done: hasLockedNote,
    },
    {
      key: 'ack',
      label: acknowledged ? 'Acknowledged' : 'Ack pending',
      done: acknowledged,
    },
    {
      key: 'correction',
      label: openCorrection ? 'Correction open' : 'No correction',
      done: !openCorrection,
      soft: !openCorrection,
    },
    ...history.slice(-3).map((h, idx) => ({
      key: `hist-${idx}`,
      label: `${h.from} → ${h.to}`,
      done: true,
      detail: h.at ? dayjs(h.at).format('D MMM') : null,
      soft: true,
    })),
  ];
}

/**
 * Client read-only view of support sessions (submitted+ timesheets)
 * and linked progress notes. Shell + table chrome match UX_UI.md.
 */
const ClientSessions = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const layout = params.get('layout') === 'calendar' ? 'calendar' : 'list';
  const [showFiltersPanel, setShowFiltersPanel] = useState(() =>
    Boolean(
      params.get('status') ||
      params.get('workType') ||
      params.get('startDate') ||
      params.get('endDate'),
    ),
  );
  const [selected, setSelected] = useState(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [sessionDetail, setSessionDetail] = useState(null);
  const [ackRow, setAckRow] = useState(null);
  const [signerName, setSignerName] = useState('');
  const [ackMethod, setAckMethod] = useState('typed');
  const [otpChallenge, setOtpChallenge] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [ackSubmitting, setAckSubmitting] = useState(false);
  const drawCanvasRef = useRef(null);
  const drawStateRef = useRef({ drawing: false });

  useEffect(() => {
    document.title = 'Sessions | Client';
  }, []);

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
      status: params.get('status') || undefined,
      workType: params.get('workType') || undefined,
      startDate: params.get('startDate') || undefined,
      endDate: params.get('endDate') || undefined,
      sort: params.get('sort') || 'date-desc',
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
  }, [params, layout, calendarMonth]);

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['clientSessions', query],
    queryFn: async () => {
      const response = await api.get('/timesheet/client-sessions', { params: query });
      return response.data?.data || { timesheets: [], total: 0, totalPages: 1, page: 1, limit: 20 };
    },
    staleTime: 60 * 1000,
    placeholderData: (previous) => previous,
  });

  const rows = (data?.timesheets || []).filter(
    (row) => !['returned', 'rejected'].includes(String(row.status || '').toLowerCase()),
  );
  const deepTimesheetId = params.get('timesheetId') || '';
  const deepIntent = params.get('intent') || '';

  useEffect(() => {
    if (!deepTimesheetId || !rows.length) return;
    const match = rows.find((row) => String(row._id) === String(deepTimesheetId));
    if (!match) return;

    const acknowledged = Boolean(match.clientAcknowledgement?.acknowledgedAt);
    if (deepIntent === 'acknowledge' && !acknowledged) {
      setAckRow(match);
      setSignerName('');
    } else {
      setSelected(match);
      setNotesOpen(true);
    }

    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('timesheetId');
      next.delete('noteId');
      next.delete('intent');
      return next;
    }, { replace: true });
  }, [deepTimesheetId, deepIntent, rows, setParams]);

  const page = Number(data?.page || query.page || 1);
  const limit = Number(data?.limit || query.limit || 20);
  const total = data?.total || 0;
  const totalPages = data?.totalPages || 1;
  const hasPrev = page > 1;
  const hasNext = page < totalPages;

  const activeFiltersCount = [
    params.get('status'),
    params.get('workType'),
    params.get('startDate'),
    params.get('endDate'),
  ].filter(Boolean).length;

  const summaryCards = useMemo(() => {
    const source = data?.timesheets || [];
    const approved = source.filter((row) => row.status === 'approved').length;
    const awaitingAck = source.filter((row) => !row.participantAcknowledgement?.signedAt).length;
    return [
      { label: 'Sessions in view', value: isLoading ? '—' : String(source.length) },
      { label: 'Approved (page)', value: isLoading ? '—' : String(approved) },
      { label: 'Awaiting acknowledgement', value: isLoading ? '—' : String(awaitingAck) },
      { label: 'Total matching', value: isLoading ? '—' : String(total) },
    ];
  }, [data?.timesheets, isLoading, total]);

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (!value) next.delete(key);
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

  const clearFilters = () => {
    const next = new URLSearchParams();
    const keepLimit = params.get('limit');
    if (keepLimit && keepLimit !== '20') next.set('limit', keepLimit);
    if (layout === 'calendar') next.set('layout', 'calendar');
    const calMonth = params.get('calMonth');
    if (calMonth) next.set('calMonth', calMonth);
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

  const handleExport = async () => {
    try {
      const { page: _page, limit: _limit, ...exportParams } = query;
      await downloadTimesheetCsv(
        api,
        '/timesheet/client-sessions',
        exportParams,
        `sessions_${Date.now()}.csv`,
      );
      toast.success('CSV exported');
    } catch (exportError) {
      toast.error(exportError?.message || exportError?.response?.data?.message || 'Export failed');
    }
  };

  const handleEvidenceExport = async () => {
    try {
      const response = await api.get('/timesheet/evidence-export', {
        params: {
          startDate: params.get('startDate') || query.startDate || undefined,
          endDate: params.get('endDate') || query.endDate || undefined,
        },
      });
      const blob = new Blob(
        [JSON.stringify(response.data?.data || response.data, null, 2)],
        { type: 'application/json' },
      );
      downloadBlob(blob, 'care-evidence-pack.json');
      toast.success('Evidence pack downloaded');
    } catch (exportError) {
      toast.error(exportError?.response?.data?.message || 'Evidence export failed');
    }
  };

  const resetAckForm = () => {
    setAckRow(null);
    setSignerName('');
    setAckMethod('typed');
    setOtpChallenge('');
    setOtpInput('');
    drawStateRef.current.drawing = false;
  };

  const startAck = (row) => {
    setAckRow(row);
    setSignerName('');
    setAckMethod('typed');
    setOtpChallenge('');
    setOtpInput('');
  };

  const ensureOtpChallenge = () => {
    if (otpChallenge) return otpChallenge;
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setOtpChallenge(code);
    return code;
  };

  const clearCanvas = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  useEffect(() => {
    if (ackMethod !== 'drawn' || !ackRow) return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';

    const pos = (event) => {
      const rect = canvas.getBoundingClientRect();
      const source = event.touches?.[0] || event;
      return {
        x: ((source.clientX - rect.left) / rect.width) * canvas.width,
        y: ((source.clientY - rect.top) / rect.height) * canvas.height,
      };
    };

    const onDown = (event) => {
      event.preventDefault();
      drawStateRef.current.drawing = true;
      const p = pos(event);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
    };
    const onMove = (event) => {
      if (!drawStateRef.current.drawing) return;
      event.preventDefault();
      const p = pos(event);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    };
    const onUp = () => {
      drawStateRef.current.drawing = false;
    };

    canvas.addEventListener('mousedown', onDown);
    canvas.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    canvas.addEventListener('touchstart', onDown, { passive: false });
    canvas.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);
    return () => {
      canvas.removeEventListener('mousedown', onDown);
      canvas.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      canvas.removeEventListener('touchstart', onDown);
      canvas.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
    };
  }, [ackMethod, ackRow]);

  const submitAcknowledge = async () => {
    if (!ackRow || !signerName.trim()) {
      toast.error('Enter your full name to acknowledge');
      return;
    }

    let evidenceRef;
    if (ackMethod === 'drawn') {
      const canvas = drawCanvasRef.current;
      if (!canvas) {
        toast.error('Signature pad unavailable');
        return;
      }
      evidenceRef = canvas.toDataURL('image/png');
      if (evidenceRef.length < 200) {
        toast.error('Please draw your signature');
        return;
      }
    } else if (ackMethod === 'otp') {
      const code = ensureOtpChallenge();
      if (otpInput.trim() !== code) {
        toast.error('OTP does not match');
        return;
      }
      evidenceRef = `otp:${code}`;
    }

    setAckSubmitting(true);
    try {
      await api.post(`/timesheet/${ackRow._id}/acknowledge`, {
        signedByRole: 'participant',
        signatureMethod: ackMethod,
        signerName: signerName.trim(),
        ...(evidenceRef ? { evidenceRef: evidenceRef.slice(0, 100000) } : {}),
      });
      toast.success('Session acknowledged');
      resetAckForm();
      refetch();
    } catch (ackError) {
      toast.error(ackError?.response?.data?.message || 'Could not acknowledge');
    } finally {
      setAckSubmitting(false);
    }
  };

  return (
    <>
      <WorkerNavbar />
      <div className="min-h-screen bg-bg-secondary">
        <ClientSidebar reserveSpace={false} navigate={navigate} />

        <main className="ml-[72px] flex h-dvh w-[calc(100%-72px)] flex-col overflow-hidden px-4 pb-4 pt-[108px] transition-[margin,width] duration-200 ease-out min-[769px]:pt-[94px] min-[900px]:ml-[var(--client-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--client-sidebar-width,280px))]">
          <div className="flex min-h-0 w-full flex-1 flex-col">
            <div className="max-h-[45dvh] shrink-0 overflow-y-auto min-[900px]:max-h-none">
              <nav aria-label="breadcrumb" className="mb-6">
                <ol className="flex flex-wrap items-center gap-2 text-body-sm text-fg-secondary">
                  <li>
                    <button
                      type="button"
                      onClick={() => navigate('/client-dashboard')}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-sm hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                    >
                      <Home className="h-4 w-4" aria-hidden="true" />
                      Dashboard
                    </button>
                  </li>
                  <li aria-hidden="true" className="text-fg-tertiary">/</li>
                  <li className="font-medium text-fg-primary">Sessions</li>
                </ol>
              </nav>

              <header className="mb-4 flex flex-col gap-4 sm:mb-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <h1 className="text-display-xs font-semibold text-fg-primary">Sessions</h1>
                  <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary sm:mt-2">
                    Read-only history of support sessions and progress notes shared for your care.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-body-sm tabular-nums text-fg-secondary" aria-live="polite">
                    {isLoading
                      ? 'Loading sessions…'
                      : `${total} session${total === 1 ? '' : 's'}`}
                    {isFetching && !isLoading ? ' · updating' : ''}
                  </p>
                  <ViewModeToggle value={layout} onChange={setLayout} />
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    className="cursor-pointer"
                    aria-expanded={showFiltersPanel}
                    aria-controls="client-session-filters"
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
                    leadingIcon={<RefreshCw className={isFetching ? 'animate-spin' : undefined} aria-hidden="true" />}
                    onClick={() => refetch()}
                    disabled={isFetching}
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
                  <Button
                    type="button"
                    variant="tertiary"
                    size="lg"
                    className="cursor-pointer"
                    onClick={handleEvidenceExport}
                  >
                    Evidence pack
                  </Button>
                </div>
              </header>

              <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
                {summaryCards.map((card) => (
                  <article
                    key={card.label}
                    className="rounded-sm border border-border-default bg-bg-elevated px-4 py-3"
                  >
                    <p className="text-body-sm text-fg-secondary">{card.label}</p>
                    <p className="mt-1 text-body-md font-medium tabular-nums text-fg-primary">
                      {card.value}
                    </p>
                  </article>
                ))}
              </div>

              {showFiltersPanel ? (
                <section
                  id="client-session-filters"
                  className="mb-4 rounded-sm border border-border-default bg-bg-elevated p-3 sm:mb-5 sm:p-4"
                  aria-label="Session filters"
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
                    <div className="min-w-[10rem] flex-1 basis-[10rem] sm:max-w-[12rem]">
                      <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Status</span>
                      <FilterSelect
                        label="Status"
                        value={params.get('status') || ''}
                        onChange={(value) => setFilter('status', value)}
                      >
                        <option value="">All statuses</option>
                        {CLIENT_STATUS_OPTIONS.map((option) => (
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

            {isError ? (
              <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
                <p className="font-medium">Sessions could not be loaded</p>
                <p className="mt-1 text-body-sm">
                  {error?.response?.data?.message || 'Something went wrong.'}
                </p>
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
            ) : layout === 'calendar' ? (
              <SessionCalendar
                month={calendarMonth}
                onMonthChange={setCalendarMonth}
                items={rows}
                loading={isLoading}
                onSelect={(row) => {
                  setSessionDetail(row);
                }}
                getTitle={(row) => formatPersonName(row.workerId) !== '—'
                  ? formatPersonName(row.workerId)
                  : 'Support session'}
              />
            ) : (
              <Table
                aria-label="Your sessions"
                aria-busy={isFetching}
                containerClassName="min-h-0 flex-1"
                className="min-w-[56rem]"
                footer={(
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                    <label className="flex items-center gap-2 text-body-sm text-fg-secondary">
                      <span>Rows</span>
                      <select
                        className={`${filterSelectClass} w-auto min-w-[4.5rem]`}
                        value={String(limit)}
                        onChange={(event) => setFilter('limit', event.target.value === '20' ? '' : event.target.value)}
                      >
                        {[10, 20, 50, 100].map((size) => (
                          <option key={size} value={size}>{size}</option>
                        ))}
                      </select>
                    </label>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="cursor-pointer"
                        disabled={!hasPrev || isFetching}
                        onClick={() => goToPage(page - 1)}
                        leadingIcon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
                      >
                        Previous
                      </Button>
                      <p className="text-body-sm tabular-nums text-fg-secondary">
                        Page {page} of {totalPages}
                      </p>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="cursor-pointer"
                        disabled={!hasNext || isFetching}
                        onClick={() => goToPage(page + 1)}
                        trailingIcon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                )}
              >
                <TableHeader>
                  <TableRow>
                    <TableHead>Date & time</TableHead>
                    <TableHead>Support worker</TableHead>
                    <TableHead>Work type</TableHead>
                    <TableHead>Hours</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={6} className={cellRule}>
                        <div className="flex items-center justify-center gap-2 py-10 text-body-sm text-fg-secondary">
                          <Loader2 className="h-4 w-4 animate-spin text-fg-brand" aria-hidden="true" />
                          Loading sessions…
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className={cellRule}>
                        <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
                          <p className="text-body-md font-medium text-fg-primary">No sessions yet</p>
                          <p className="max-w-md text-body-sm text-fg-secondary">
                            When a support worker submits time for you, sessions and progress notes appear here.
                          </p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    rows.map((row) => {
                      const work = getWorkTypeInfo(row.workType);
                      const acknowledged = Boolean(row.participantAcknowledgement?.signedAt);
                      const timeline = buildSessionTimeline(row);
                      return (
                        <TableRow key={row._id}>
                          <TableCell className={cellRule}>
                            <div className="flex flex-col">
                              <span className="text-body-md text-fg-primary">
                                {row.clockIn ? dayjs(row.clockIn).format('D MMM YYYY') : '—'}
                              </span>
                              <span className="text-body-sm tabular-nums text-fg-secondary">
                                {row.clockIn ? dayjs(row.clockIn).format('h:mm A') : ''}
                                {row.clockOut ? ` – ${dayjs(row.clockOut).format('h:mm A')}` : ''}
                              </span>
                              <ol
                                className="mt-2 flex flex-wrap items-center gap-1.5"
                                aria-label="Session timeline"
                              >
                                {timeline.filter((step) => !step.soft || step.key === 'correction').map((step, index, list) => (
                                  <li key={step.key} className="flex items-center gap-1.5">
                                    {step.key === 'session' ? (
                                      <StatusChip status={row.status} />
                                    ) : (
                                      <Badge
                                        variant={step.done ? (step.key === 'correction' && step.label === 'Correction open' ? 'warning' : 'success') : 'gray'}
                                        size="lg"
                                      >
                                        {step.label}
                                      </Badge>
                                    )}
                                    {index < list.length - 1 ? (
                                      <span className="text-fg-quaternary" aria-hidden="true">→</span>
                                    ) : null}
                                  </li>
                                ))}
                              </ol>
                            </div>
                          </TableCell>
                          <TableCell className={`${cellRule} text-body-md text-fg-primary`}>
                            {formatPersonName(row.workerId) || '—'}
                          </TableCell>
                          <TableCell className={cellRule}>
                            <Badge variant={work?.variant || 'brand'} size="lg">
                              {work?.label || row.workType}
                            </Badge>
                          </TableCell>
                          <TableCell className={`${cellRule} text-body-md tabular-nums text-fg-primary`}>
                            {Number(row.totalHours || 0).toFixed(1)}
                          </TableCell>
                          <TableCell className={cellRule}>
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant={getStatusBadgeVariant(row.status)} size="lg">
                                {formatStatusLabel(row.status)}
                              </Badge>
                              {acknowledged ? (
                                <Badge variant="success" size="lg">Acknowledged</Badge>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell className={`${cellRule} text-right`}>
                            <div className="flex flex-wrap justify-end gap-2">
                              <Button
                                type="button"
                                variant="tertiary"
                                size="sm"
                                className="cursor-pointer"
                                leadingIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                                onClick={() => setSessionDetail(row)}
                              >
                                Details
                              </Button>
                              {!acknowledged ? (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  className="cursor-pointer"
                                  onClick={() => startAck(row)}
                                >
                                  Acknowledge
                                </Button>
                              ) : null}
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="cursor-pointer"
                                leadingIcon={<FileText className="h-3.5 w-3.5" aria-hidden="true" />}
                                onClick={() => {
                                  setSelected(row);
                                  setNotesOpen(true);
                                }}
                              >
                                Progress notes
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        </main>
      </div>

      <FormDialog
        open={Boolean(ackRow)}
        onOpenChange={(open) => {
          if (!open && !ackSubmitting) resetAckForm();
        }}
        title="Acknowledge session"
        description="Confirm this support session with typed name, drawn signature, or one-time code."
        onClose={() => {
          if (ackSubmitting) return;
          resetAckForm();
        }}
        closeDisabled={ackSubmitting}
        footer={(
          <div className="grid w-full grid-cols-2 gap-3 sm:ml-auto sm:w-auto">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full cursor-pointer"
              disabled={ackSubmitting}
              onClick={resetAckForm}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full cursor-pointer"
              disabled={ackSubmitting || !signerName.trim()}
              onClick={submitAcknowledge}
            >
              {ackSubmitting ? 'Saving…' : 'Acknowledge'}
            </Button>
          </div>
        )}
      >
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-body-sm font-medium text-fg-secondary">Method</p>
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'typed', label: 'Typed' },
                { id: 'drawn', label: 'Draw' },
                { id: 'otp', label: 'OTP' },
              ].map((method) => (
                <Button
                  key={method.id}
                  type="button"
                  size="sm"
                  variant={ackMethod === method.id ? 'primary' : 'secondary'}
                  className="cursor-pointer"
                  onClick={() => {
                    setAckMethod(method.id);
                    if (method.id === 'otp') ensureOtpChallenge();
                  }}
                >
                  {method.label}
                </Button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">Full name</span>
            <Input
              size="md"
              value={signerName}
              onChange={(event) => setSignerName(event.target.value)}
              placeholder="Your full name"
              className="bg-bg-secondary focus-within:bg-bg-primary"
              autoFocus
            />
          </label>

          {ackMethod === 'drawn' ? (
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-body-sm font-medium text-fg-secondary">Signature</span>
                <Button type="button" variant="tertiary" size="sm" className="cursor-pointer" onClick={clearCanvas}>
                  Clear
                </Button>
              </div>
              <canvas
                ref={drawCanvasRef}
                width={480}
                height={160}
                className="w-full touch-none rounded-sm border border-border-default bg-bg-primary"
                aria-label="Draw signature"
              />
            </div>
          ) : null}

          {ackMethod === 'otp' ? (
            <div className="space-y-3">
              <p className="text-body-sm text-fg-secondary">
                Enter this one-time code to confirm: <span className="font-medium text-fg-primary">{otpChallenge || ensureOtpChallenge()}</span>
              </p>
              <label className="block">
                <span className="mb-1.5 block text-body-sm font-medium text-fg-secondary">OTP</span>
                <Input
                  size="md"
                  value={otpInput}
                  onChange={(event) => setOtpInput(event.target.value)}
                  placeholder="6-digit code"
                  className="bg-bg-secondary focus-within:bg-bg-primary"
                  inputMode="numeric"
                />
              </label>
            </div>
          ) : null}
        </div>
      </FormDialog>

      <FormDrawer
        open={Boolean(sessionDetail)}
        onOpenChange={(open) => {
          if (!open) setSessionDetail(null);
        }}
        title="Session details"
        description={
          sessionDetail
            ? `${formatPersonName(sessionDetail.workerId) || 'Support worker'} · ${
              sessionDetail.clockIn
                ? dayjs(sessionDetail.clockIn).format('D MMM YYYY')
                : 'Session'
            }`
            : undefined
        }
        onClose={() => setSessionDetail(null)}
        footer={(
          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full cursor-pointer"
              onClick={() => setSessionDetail(null)}
            >
              Close
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full cursor-pointer"
              leadingIcon={<FileText className="h-4 w-4" aria-hidden="true" />}
              onClick={() => {
                if (!sessionDetail) return;
                setSelected(sessionDetail);
                setNotesOpen(true);
                setSessionDetail(null);
              }}
            >
              Progress notes
            </Button>
            {sessionDetail && !sessionDetail.participantAcknowledgement?.signedAt ? (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full cursor-pointer sm:col-span-2"
                onClick={() => {
                  startAck(sessionDetail);
                  setSessionDetail(null);
                }}
              >
                Acknowledge session
              </Button>
            ) : null}
          </div>
        )}
      >
        {sessionDetail ? (
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip status={sessionDetail.status} />
              <Badge variant={getWorkTypeInfo(sessionDetail.workType).variant} size="lg">
                {getWorkTypeInfo(sessionDetail.workType).label}
              </Badge>
              {sessionDetail.participantAcknowledgement?.signedAt ? (
                <Badge variant="success" size="lg">Acknowledged</Badge>
              ) : (
                <Badge variant="warning" size="lg">Ack pending</Badge>
              )}
            </div>

            <DrawerSection title="Care record" hint="What still needs to happen for this session.">
              <ComplianceChecklist
                compliance={
                  sessionDetail.compliance || {
                    hasAck: Boolean(sessionDetail.participantAcknowledgement?.signedAt),
                    hasLockedNote: Boolean(
                      sessionDetail.compliance?.hasLockedNote
                      || (sessionDetail.progressNotes || []).some((n) =>
                        ['submitted', 'reviewed', 'approved'].includes(n.status),
                      ),
                    ),
                    canApprove: false,
                    blockers: [],
                    warnings: [],
                  }
                }
              />
            </DrawerSection>

            <DrawerSection title="Session">
              <RecordRows
                compact
                rows={[
                  ['Support worker', formatPersonName(sessionDetail.workerId) || '—'],
                  [
                    'When',
                    sessionDetail.clockIn
                      ? `${dayjs(sessionDetail.clockIn).format('D MMM YYYY, h:mm A')}${
                        sessionDetail.clockOut
                          ? ` – ${dayjs(sessionDetail.clockOut).format('h:mm A')}`
                          : ''
                      }`
                      : '—',
                  ],
                  ['Hours', Number(sessionDetail.totalHours || 0).toFixed(1)],
                  sessionDetail.location?.address
                    ? ['Location', sessionDetail.location.address]
                    : null,
                  sessionDetail.participantAcknowledgement?.signedAt
                    ? [
                      'Acknowledged',
                      `${dayjs(sessionDetail.participantAcknowledgement.signedAt).format('D MMM YYYY, h:mm A')}${
                        sessionDetail.participantAcknowledgement.method
                          ? ` · ${sessionDetail.participantAcknowledgement.method}`
                          : ''
                      }`,
                    ]
                    : ['Acknowledged', 'Not yet'],
                ]}
              />
            </DrawerSection>
          </div>
        ) : null}
      </FormDrawer>

      <ProgressNoteDrawer
        open={notesOpen}
        onClose={() => {
          setNotesOpen(false);
          setSelected(null);
        }}
        selectedTimesheet={selected}
        timesheet={selected}
      />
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

export default ClientSessions;
