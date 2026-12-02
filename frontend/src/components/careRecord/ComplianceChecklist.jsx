import { AlertTriangle, CheckCircle2, Circle, Clock3, XCircle } from 'lucide-react';
import PropTypes from 'prop-types';
import { messageForBlocker } from '../../constants/careRecordBlockers';
import { Badge } from '../ui/badge';
import { cn } from '../../lib/cn';

function RowIcon({ ok, soft }) {
  if (ok) return <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-fg-success" aria-hidden />;
  if (soft) return <AlertTriangle className="mt-0.5 size-4 shrink-0 text-fg-warning" aria-hidden />;
  return <XCircle className="mt-0.5 size-4 shrink-0 text-fg-error" aria-hidden />;
}

/**
 * Drawer checklist for care-record gates.
 * audience=admin → approve framing; audience=client → participant-friendly readiness.
 */
export default function ComplianceChecklist({ compliance, className, audience = 'admin' }) {
  if (!compliance) {
    return <p className="text-body-sm text-fg-secondary">Compliance details unavailable.</p>;
  }

  const isClient = audience === 'client';
  const hasAck = Boolean(compliance.hasAck ?? compliance.participantAcknowledged);
  const hasLockedNote = Boolean(
    compliance.hasLockedNote
      ?? (compliance.submittedProgressNoteCount != null
        ? compliance.submittedProgressNoteCount > 0
        : !compliance.needsProgressNoteForApproval),
  );
  const noteOverdue = Boolean(compliance.noteOverdue);
  const noteLate = Boolean(compliance.noteLate);
  const draftNoteCount = Number(compliance.draftNoteCount || 0);
  const ackStale = Boolean(compliance.ackStale);
  const blockers = compliance.blockers || [];
  const warnings = compliance.warnings || [];
  const canApprove = compliance.canApprove != null
    ? Boolean(compliance.canApprove)
    : blockers.length === 0;
  const recordReady = hasAck && hasLockedNote && !ackStale && !noteOverdue;

  const rows = [
    {
      key: 'ack',
      ok: hasAck && !ackStale,
      soft: hasAck && ackStale,
      label: !hasAck
        ? (isClient ? 'Your acknowledgement is still needed' : 'Participant acknowledgement required')
        : ackStale
          ? (isClient
            ? 'Hours changed after you signed — please acknowledge again'
            : 'Acknowledgement is stale — hours changed after signing')
          : (isClient ? 'You have acknowledged this session' : 'Participant acknowledged'),
    },
    {
      key: 'note',
      ok: hasLockedNote,
      label: hasLockedNote
        ? draftNoteCount > 0
          ? (isClient
            ? `Progress note on file (${draftNoteCount} draft${draftNoteCount === 1 ? '' : 's'} still open)`
            : `Locked progress note on file (${draftNoteCount} extra draft${draftNoteCount === 1 ? '' : 's'})`)
          : (isClient ? 'Progress note on file' : 'Locked progress note on file')
        : (isClient
          ? 'Waiting for your support worker to lock a progress note'
          : 'At least one locked progress note required'),
    },
    {
      key: 'timing',
      ok: !noteOverdue && !noteLate,
      soft: noteLate && !noteOverdue,
      label: noteOverdue
        ? (isClient ? 'Progress note is overdue' : 'Progress note overdue')
        : noteLate
          ? (isClient ? 'Progress note was submitted late' : 'Progress note late')
          : (isClient ? 'Note timing looks fine' : 'Note timing acceptable'),
    },
  ];

  if (compliance.breaksOk === false) {
    rows.push({
      key: 'breaks',
      ok: false,
      label: isClient ? 'Break times need a correction' : 'Break times need correction',
    });
  }

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={(isClient ? recordReady : canApprove) ? 'success' : 'error'} size="lg">
          {isClient
            ? (recordReady ? 'Record complete' : 'Action needed')
            : (canApprove ? 'Ready to approve' : 'Blocked')}
        </Badge>
        {hasAck ? (
          <Badge variant="success" size="lg" fill="outline">Acknowledged</Badge>
        ) : (
          <Badge variant="error" size="lg" fill="outline">Acknowledge needed</Badge>
        )}
        {hasLockedNote ? (
          <Badge variant="success" size="lg" fill="outline">Note on file</Badge>
        ) : (
          <Badge variant="warning" size="lg" fill="outline">Note needed</Badge>
        )}
        {noteOverdue || noteLate ? (
          <Badge variant={noteOverdue ? 'error' : 'warning'} size="lg" fill="outline">
            {noteOverdue ? 'Overdue' : 'Late'}
          </Badge>
        ) : null}
      </div>

      <ul className="space-y-2.5">
        {rows.map((row) => (
          <li key={row.key} className="flex items-start gap-2 text-body-sm">
            <RowIcon ok={row.ok} soft={row.soft} />
            <span className={row.ok ? 'text-fg-primary' : row.soft ? 'text-fg-warning' : 'text-fg-primary'}>
              {row.label}
            </span>
          </li>
        ))}
      </ul>

      {blockers.length > 0 && !isClient ? (
        <div className="rounded-sm border border-border-error bg-bg-error-subtle px-3 py-2.5">
          <p className="text-body-sm font-medium text-fg-error">Blockers</p>
          <ul className="mt-1.5 space-y-1">
            {blockers.map((b) => (
              <li key={b.code || b.message} className="flex items-start gap-2 text-body-sm text-fg-primary">
                <Circle className="mt-1.5 size-1.5 shrink-0 fill-current text-fg-error" aria-hidden />
                <span>{messageForBlocker(b.code, b.message)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {warnings.length > 0 ? (
        <div className="rounded-sm border border-border-warning bg-bg-warning-subtle px-3 py-2.5">
          <p className="flex items-center gap-1.5 text-body-sm font-medium text-fg-warning">
            <Clock3 className="size-3.5" aria-hidden />
            {isClient ? 'Things to be aware of' : 'Warnings'}
          </p>
          <ul className="mt-1.5 space-y-1">
            {warnings.map((w) => (
              <li key={w.code || w.message} className="flex items-start gap-2 text-body-sm text-fg-primary">
                <Circle className="mt-1.5 size-1.5 shrink-0 fill-current text-fg-warning" aria-hidden />
                <span>{messageForBlocker(w.code, w.message)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="text-body-sm text-fg-secondary">
        {isClient
          ? (recordReady
            ? 'This session has the note and acknowledgement needed for your care record.'
            : 'Finish the open items above so this session stays complete for your care record.')
          : (canApprove
            ? 'All approval gates are clear.'
            : 'Clear blockers before approving this care record.')}
      </p>
    </div>
  );
}

ComplianceChecklist.propTypes = {
  compliance: PropTypes.object,
  className: PropTypes.string,
  audience: PropTypes.oneOf(['admin', 'client']),
};
