export const mapSortParam = (field, direction) => {
  if (!field) return null;
  const dir = direction === 'asc' ? 'asc' : 'desc';
  switch (field) {
    case 'clockIn':
      return dir === 'asc' ? 'date-asc' : 'date-desc';
    case 'totalHours':
      return dir === 'asc' ? 'hours-asc' : 'hours-desc';
    case 'totalPay':
      return dir === 'asc' ? 'pay-asc' : 'pay-desc';
    case 'status':
      return 'status';
    default:
      return null;
  }
};

export const computeAnalytics = (items = []) => {
  const totals = items.reduce(
    (acc, t) => {
      acc.totalHours += Number(t.totalHours || 0);
      acc.totalPay += Number(t.totalPay || 0);
      const s = (t.status || 'draft').toLowerCase();
      acc.statusBreakdown[s] = (acc.statusBreakdown[s] || 0) + 1;
      return acc;
    },
    { totalHours: 0, totalPay: 0, statusBreakdown: {} },
  );
  return {
    totalHours: totals.totalHours,
    totalPay: totals.totalPay,
    avgHours: items.length ? totals.totalHours / items.length : 0,
    statusBreakdown: totals.statusBreakdown,
  };
};

export const clientSortTimesheets = (items, field, direction) => {
  if (!field) return items;
  const dir = direction === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    const av = a?.[field];
    const bv = b?.[field];
    if (av == null && bv == null) return 0;
    if (av == null) return -1 * dir;
    if (bv == null) return 1 * dir;
    if (typeof av === 'number' && typeof bv === 'number') {
      return (av - bv) * dir;
    }
    const as = String(av).toLowerCase();
    const bs = String(bv).toLowerCase();
    if (as < bs) return -1 * dir;
    if (as > bs) return 1 * dir;
    return 0;
  });
};

export const formatDateTimeLocal = (value) => {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const pad2 = (n) => String(n).padStart(2, '0');

/** Date portion for DateField (keeps calendar day; time is separate). */
export const getDatePart = (value) => {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** HH:mm for Paubha Input type="time". */
export const getTimePart = (value) => {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

/** Merge DateField day + time string into one Date (local). */
export const combineDateAndTime = (date, timeStr) => {
  if (!date) return null;
  const d = date instanceof Date ? new Date(date) : new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  const [hh = '0', mm = '0'] = String(timeStr || '00:00').split(':');
  d.setHours(Number(hh) || 0, Number(mm) || 0, 0, 0);
  return d;
};

/** Clock-out must be strictly after clock-in when both are set. */
export const isClockOutAfterClockIn = (clockIn, clockOut) => {
  if (!clockIn || !clockOut) return true;
  const start = clockIn instanceof Date ? clockIn : new Date(clockIn);
  const end = clockOut instanceof Date ? clockOut : new Date(clockOut);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;
  return end.getTime() > start.getTime();
};

export const formatDuration = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}h ${mins}m`;
};

export const formatFilterDateForApi = (date) => {
  if (!date) return '';
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const parseFilterDateFromApi = (value) => {
  if (!value) return null;
  const d = new Date(`${value}T12:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const getStatusBadgeVariant = (status) => {
  switch ((status || '').toLowerCase()) {
    case 'approved':
      return 'success';
    case 'submitted':
    case 'pending_review':
    case 'returned':
      return 'warning';
    case 'rejected':
      return 'error';
    case 'draft':
      return 'gray';
    default:
      return 'gray';
  }
};

export const formatStatusLabel = (status) => {
  const s = (status || 'draft').toLowerCase();
  if (s === 'pending_review') return 'Pending review';
  if (s === 'returned') return 'Returned';
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const getWorkTypeInfo = (type) => {
  const types = {
    support: { label: 'Support', variant: 'brand' },
    care: { label: 'Care', variant: 'success' },
    administrative: { label: 'Admin', variant: 'gray' },
    training: { label: 'Training', variant: 'brand' },
    travel: { label: 'Travel', variant: 'warning' },
    other: { label: 'Other', variant: 'gray' },
  };
  return types[type] || types.other;
};

export const getShortId = (id) => {
  if (!id) return '';
  return String(id).slice(-6).toUpperCase();
};

export const WORK_TYPE_OPTIONS = [
  { value: 'support', label: 'Support' },
  { value: 'care', label: 'Care' },
  { value: 'administrative', label: 'Administrative' },
  { value: 'training', label: 'Training' },
  { value: 'travel', label: 'Travel' },
  { value: 'other', label: 'Other' },
];

export const STATUS_FILTER_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'pending_review', label: 'Pending review' },
  { value: 'returned', label: 'Returned' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];

export const formatPersonName = (person) => {
  if (!person || typeof person !== 'object') return '';
  const full = [person.firstName, person.lastName].filter(Boolean).join(' ').trim();
  return full || person.fullName || person.email || '';
};
