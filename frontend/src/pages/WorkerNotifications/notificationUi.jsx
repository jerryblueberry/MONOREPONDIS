import {
  Bell,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FileText,
  Info,
  NotebookPen,
} from 'lucide-react';

export const NOTIFICATION_TYPE_FILTER_OPTIONS = [
  { value: 'all', label: 'All types' },
  { value: 'application-status', label: 'Application status' },
  { value: 'job-update', label: 'Job updates' },
  { value: 'document-verification', label: 'Documents' },
  { value: 'certificate-status', label: 'Certificate status' },
  { value: 'certificate-expiry', label: 'Certificate expiry' },
  { value: 'timesheet-update', label: 'Timesheets' },
  { value: 'progress-note-update', label: 'Progress notes' },
  { value: 'payment', label: 'Payments' },
  { value: 'message', label: 'Messages' },
  { value: 'system', label: 'System' },
];

export const SORT_BY_OPTIONS = [
  { value: 'createdAt', label: 'Sort by date' },
  { value: 'title', label: 'Sort by title' },
  { value: 'type', label: 'Sort by type' },
];

export function getTypeLabel(type) {
  const match = NOTIFICATION_TYPE_FILTER_OPTIONS.find((opt) => opt.value === type);
  if (match && match.value !== 'all') return match.label;
  if (!type) return 'Notification';
  return type.replace(/-/g, ' ');
}

export function getTypeBadgeVariant(type) {
  switch (type) {
    case 'application-status':
      return 'success';
    case 'job-update':
    case 'message':
      return 'brand';
    case 'timesheet-update':
      return 'brand';
    case 'progress-note-update':
      return 'success';
    case 'certificate-status':
    case 'certificate-expiry':
      return 'warning';
    case 'document-verification':
      return 'gray';
    case 'payment':
      return 'warning';
    case 'system':
      return 'gray';
    default:
      return 'gray';
  }
}

export function getPriorityBadge(priority) {
  switch ((priority || '').toLowerCase()) {
    case 'urgent':
      return { label: 'Urgent', variant: 'error' };
    case 'high':
      return { label: 'High priority', variant: 'error' };
    case 'low':
      return { label: 'Low', variant: 'gray' };
    default:
      return null;
  }
}

const iconToneClass = {
  'application-status': 'text-fg-success',
  'job-update': 'text-fg-brand',
  'document-verification': 'text-fg-secondary',
  'certificate-status': 'text-fg-warning',
  'certificate-expiry': 'text-fg-warning',
  'timesheet-update': 'text-fg-brand',
  'progress-note-update': 'text-fg-success',
  payment: 'text-fg-warning',
  message: 'text-fg-brand',
  system: 'text-fg-secondary',
  default: 'text-fg-tertiary',
};

export function NotificationTypeIcon({ type, className = 'h-4 w-4 shrink-0' }) {
  const tone = iconToneClass[type] || iconToneClass.default;
  const combined = `${className} ${tone}`;

  switch (type) {
    case 'application-status':
      return <CheckCircle2 className={combined} aria-hidden="true" />;
    case 'job-update':
      return <Briefcase className={combined} aria-hidden="true" />;
    case 'timesheet-update':
      return <ClipboardList className={combined} aria-hidden="true" />;
    case 'progress-note-update':
      return <NotebookPen className={combined} aria-hidden="true" />;
    case 'document-verification':
    case 'certificate-status':
    case 'certificate-expiry':
      return <FileText className={combined} aria-hidden="true" />;
    case 'payment':
      return <CreditCard className={combined} aria-hidden="true" />;
    case 'message':
      return <Bell className={combined} aria-hidden="true" />;
    case 'system':
      return <Info className={combined} aria-hidden="true" />;
    default:
      return <Bell className={combined} aria-hidden="true" />;
  }
}
