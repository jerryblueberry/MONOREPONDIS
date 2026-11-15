import { Badge } from '../ui/badge';

const TIMESHEET_VARIANT = {
  draft: 'gray',
  submitted: 'brand',
  pending_review: 'warning',
  returned: 'warning',
  approved: 'success',
  rejected: 'error',
};

const NOTE_VARIANT = {
  draft: 'gray',
  submitted: 'brand',
  reviewed: 'warning',
  approved: 'success',
  archived: 'gray',
};

const LABELS = {
  draft: 'Draft',
  submitted: 'Submitted',
  pending_review: 'Pending review',
  returned: 'Returned',
  approved: 'Approved',
  rejected: 'Rejected',
  reviewed: 'Reviewed',
  archived: 'Archived',
};

/**
 * Shared status vocabulary for timesheets and progress notes.
 */
export default function StatusChip({ status, kind = 'timesheet', className }) {
  const key = String(status || 'draft').toLowerCase();
  const map = kind === 'note' ? NOTE_VARIANT : TIMESHEET_VARIANT;
  return (
    <Badge variant={map[key] || 'gray'} size="lg" className={className}>
      {LABELS[key] || key}
    </Badge>
  );
}
