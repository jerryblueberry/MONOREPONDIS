import PropTypes from 'prop-types';
import dayjs from 'dayjs';
import { Badge } from '../ui/badge';

const ACTION_VARIANT = {
  created: 'success',
  updated: 'brand',
  submitted: 'brand',
  approved: 'success',
  rejected: 'error',
  returned: 'warning',
  deleted: 'error',
  archived: 'gray',
  addendum: 'warning',
  shared: 'warning',
  status_changed: 'warning',
  reviewed: 'warning',
  read: 'gray',
  acknowledged: 'success',
  clocked_in: 'brand',
  clocked_out: 'brand',
  break_added: 'gray',
  break_removed: 'gray',
};

const labelize = (value) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

const entityLabel = (log) => {
  if (log.entityType === 'ProgressNote') return 'Progress note';
  if (log.entityType === 'Timesheet') return 'Timesheet';
  return null;
};

/**
 * Activity timeline for timesheet and/or progress-note audit events.
 */
const TimesheetandNoteAuditLog = ({
  auditLogs = [],
  progressNotes,
  emptyLabel = 'No activity yet.',
}) => {
  const logs = Array.isArray(auditLogs) && auditLogs.length > 0
    ? auditLogs
    : progressNotes?.auditLogs || [];

  if (!logs.length) {
    return (
      <p className="rounded-sm border border-dashed border-border-default px-3 py-4 text-center text-body-sm text-fg-secondary">
        {emptyLabel}
      </p>
    );
  }

  return (
    <ol className="flex flex-col gap-3">
      {logs.map((log) => {
        const actor =
          log.createdBy?.name ||
          [log.createdBy?.firstName, log.createdBy?.lastName].filter(Boolean).join(' ') ||
          log.createdBy?.email ||
          'System';
        const entity = entityLabel(log);

        return (
          <li
            key={log._id || `${log.entityType}-${log.action}-${log.createdAt}`}
            className="rounded-sm border border-border-default bg-bg-primary px-3 py-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={ACTION_VARIANT[log.action] || 'gray'} size="lg">
                  {labelize(log.action)}
                </Badge>
                {entity ? (
                  <Badge variant="gray" size="lg" fill="subtle">
                    {entity}
                  </Badge>
                ) : null}
              </div>
              <p className="text-body-sm text-fg-tertiary">
                {log.createdAt ? dayjs(log.createdAt).format('MMM D, YYYY h:mm A') : '—'}
              </p>
            </div>
            <p className="mt-2 text-body-sm text-fg-primary">
              {log.description || labelize(log.action)}
            </p>
            <p className="mt-1 text-body-sm text-fg-secondary">By {actor}</p>
          </li>
        );
      })}
    </ol>
  );
};

TimesheetandNoteAuditLog.propTypes = {
  auditLogs: PropTypes.array,
  progressNotes: PropTypes.object,
  emptyLabel: PropTypes.string,
};

export default TimesheetandNoteAuditLog;
