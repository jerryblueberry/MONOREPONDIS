import { CheckCircle2, FileText, AlertTriangle, Clock3, XCircle } from 'lucide-react';
import { messageForBlocker } from '../../constants/careRecordBlockers';

function IconTip({ title, children, tone = 'muted' }) {
  const toneClass =
    tone === 'ok'
      ? 'text-fg-success'
      : tone === 'warn'
        ? 'text-fg-warning'
        : tone === 'error'
          ? 'text-fg-error'
          : 'text-fg-quaternary';
  return (
    <span className={`inline-flex ${toneClass}`} title={title} aria-label={title}>
      {children}
    </span>
  );
}

/**
 * Compact ack / note / late indicators driven by compliance payload.
 */
export default function ComplianceIcons({ compliance, className = '' }) {
  if (!compliance) {
    return <span className={`text-body-sm text-fg-quaternary ${className}`}>—</span>;
  }

  const blockerHint = (compliance.blockers || [])
    .map((b) => messageForBlocker(b.code, b.message))
    .join(' · ');

  return (
    <div className={`inline-flex items-center gap-2 ${className}`} title={blockerHint || undefined}>
      <IconTip
        title={compliance.hasAck ? 'Acknowledged' : 'Acknowledgement required'}
        tone={compliance.hasAck ? 'ok' : 'error'}
      >
        {compliance.hasAck ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />}
      </IconTip>
      <IconTip
        title={
          compliance.hasLockedNote
            ? compliance.draftNoteCount > 0
              ? 'Locked note present (extra drafts)'
              : 'Locked progress note'
            : 'Locked progress note required'
        }
        tone={compliance.hasLockedNote ? (compliance.draftNoteCount > 0 ? 'warn' : 'ok') : 'error'}
      >
        <FileText className="size-4" />
      </IconTip>
      {(compliance.noteLate || compliance.noteOverdue) && (
        <IconTip
          title={compliance.noteOverdue ? 'Note overdue' : 'Note late'}
          tone={compliance.noteOverdue ? 'error' : 'warn'}
        >
          {compliance.noteOverdue ? <AlertTriangle className="size-4" /> : <Clock3 className="size-4" />}
        </IconTip>
      )}
    </div>
  );
}
