/**
 * Mirror of backend/constants/careRecordBlockers.js — UI must use this map.
 */

export const COMPLIANCE_BLOCKERS = Object.freeze({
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

export const COMPLIANCE_WARNINGS = Object.freeze({
  DRAFT_NOTES_PRESENT: 'DRAFT_NOTES_PRESENT',
  NOTE_LATE: 'NOTE_LATE',
  NOTE_OVERDUE: 'NOTE_OVERDUE',
  NOTE_MISSING_WARN: 'NOTE_MISSING_WARN',
});

export const BLOCKER_MESSAGES = Object.freeze({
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

export const WARNING_MESSAGES = Object.freeze({
  [COMPLIANCE_WARNINGS.DRAFT_NOTES_PRESENT]:
    'Extra draft progress notes exist alongside a locked note',
  [COMPLIANCE_WARNINGS.NOTE_LATE]:
    'Progress note was submitted after the late threshold',
  [COMPLIANCE_WARNINGS.NOTE_OVERDUE]:
    'Progress note is overdue relative to clock-out',
  [COMPLIANCE_WARNINGS.NOTE_MISSING_WARN]:
    'No locked progress note linked to this timesheet',
});

export function messageForBlocker(code, fallback) {
  return BLOCKER_MESSAGES[code] || WARNING_MESSAGES[code] || fallback || code;
}
