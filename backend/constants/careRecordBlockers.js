/**
 * Shared care-record compliance blocker / warning codes.
 * Frontend mirrors messages — do not invent UI copy.
 */

const COMPLIANCE_BLOCKERS = Object.freeze({
  ACK_REQUIRED: 'ACK_REQUIRED',
  NOTE_REQUIRED: 'NOTE_REQUIRED',
  INVALID_STATUS: 'INVALID_STATUS',
  BREAKS_INVALID: 'BREAKS_INVALID',
  ALREADY_APPROVED: 'ALREADY_APPROVED',
  FORCE_REASON_REQUIRED: 'FORCE_REASON_REQUIRED',
  FORCE_NOT_PERMITTED: 'FORCE_NOT_PERMITTED',
  ACK_STALE: 'ACK_STALE',
  INVALID_TRANSITION: 'INVALID_TRANSITION',
});

const COMPLIANCE_WARNINGS = Object.freeze({
  DRAFT_NOTES_PRESENT: 'DRAFT_NOTES_PRESENT',
  NOTE_LATE: 'NOTE_LATE',
  NOTE_OVERDUE: 'NOTE_OVERDUE',
  NOTE_MISSING_WARN: 'NOTE_MISSING_WARN',
});

const BLOCKER_MESSAGES = Object.freeze({
  [COMPLIANCE_BLOCKERS.ACK_REQUIRED]:
    'Participant acknowledgment is required before approval',
  [COMPLIANCE_BLOCKERS.NOTE_REQUIRED]:
    'At least one locked progress note is required before approval',
  [COMPLIANCE_BLOCKERS.INVALID_STATUS]:
    'Only submitted timesheets can be approved',
  [COMPLIANCE_BLOCKERS.BREAKS_INVALID]:
    'Break times are invalid for this session',
  [COMPLIANCE_BLOCKERS.ALREADY_APPROVED]:
    'Timesheet is already approved',
  [COMPLIANCE_BLOCKERS.FORCE_REASON_REQUIRED]:
    'A reason is required to approve without a locked progress note',
  [COMPLIANCE_BLOCKERS.FORCE_NOT_PERMITTED]:
    'You do not have permission to force-approve without a progress note',
  [COMPLIANCE_BLOCKERS.ACK_STALE]:
    'Hours changed after acknowledgment; participant must acknowledge again',
  [COMPLIANCE_BLOCKERS.INVALID_TRANSITION]:
    'Timesheet status changed; refresh and try again',
});

const WARNING_MESSAGES = Object.freeze({
  [COMPLIANCE_WARNINGS.DRAFT_NOTES_PRESENT]:
    'Extra draft progress notes exist alongside a locked note',
  [COMPLIANCE_WARNINGS.NOTE_LATE]:
    'Progress note was submitted after the late threshold',
  [COMPLIANCE_WARNINGS.NOTE_OVERDUE]:
    'Progress note is overdue relative to clock-out',
  [COMPLIANCE_WARNINGS.NOTE_MISSING_WARN]:
    'No locked progress note linked to this timesheet',
});

function blocker(code, messageOverride) {
  return {
    code,
    message: messageOverride || BLOCKER_MESSAGES[code] || code,
  };
}

function warning(code, messageOverride) {
  return {
    code,
    message: messageOverride || WARNING_MESSAGES[code] || code,
  };
}

/** Strict approve gates on when flag is not explicitly false. */
function isStrictApproveEnabled() {
  return String(process.env.CARE_RECORD_STRICT_APPROVE || 'true').toLowerCase() !== 'false';
}

/** Note required unless NOTE_REQUIRED_BEFORE_APPROVE=false (bootstrap). */
function isNoteRequiredBeforeApprove() {
  return String(process.env.NOTE_REQUIRED_BEFORE_APPROVE || 'true').toLowerCase() !== 'false';
}

/**
 * Force-approve is a separate capability from normal admin approve.
 * Grant via user.permissions including 'timesheet:forceApprove', or
 * CARE_RECORD_FORCE_APPROVE_FOR_ADMINS=true for all admins.
 */
function canForceApproveTimesheet(user) {
  if (!user || user.role !== 'admin') return false;
  const perms = user.permissions;
  if (Array.isArray(perms) && perms.includes('timesheet:forceApprove')) return true;
  return String(process.env.CARE_RECORD_FORCE_APPROVE_FOR_ADMINS || 'false').toLowerCase() === 'true';
}

module.exports = {
  COMPLIANCE_BLOCKERS,
  COMPLIANCE_WARNINGS,
  BLOCKER_MESSAGES,
  WARNING_MESSAGES,
  blocker,
  warning,
  isStrictApproveEnabled,
  isNoteRequiredBeforeApprove,
  canForceApproveTimesheet,
};
