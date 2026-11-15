/**
 * Shared care-record complianceState for timesheet approve gates and list enrichment.
 *
 * Note semantics:
 * - At least one locked note (submitted | reviewed | approved) required to approve.
 * - Extra draft notes → warning only, not a blocker.
 * - Legacy note status `reviewed` counts as locked.
 */

const crypto = require('crypto');
const {
  COMPLIANCE_BLOCKERS,
  COMPLIANCE_WARNINGS,
  blocker,
  warning,
  isStrictApproveEnabled,
  isNoteRequiredBeforeApprove,
  canForceApproveTimesheet,
} = require('../constants/careRecordBlockers');

const LOCKED_NOTE_STATUSES = Object.freeze(['submitted', 'reviewed', 'approved']);
const APPROVABLE_TIMESHEET_STATUSES = Object.freeze(['submitted', 'pending_review']);

const DEFAULT_LATE_HOURS = 24;
const DEFAULT_OVERDUE_HOURS = 48;

function parseDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function validateBreaks(timesheet) {
  const clockIn = parseDate(timesheet?.clockIn);
  const clockOut = parseDate(timesheet?.clockOut);
  const breaks = Array.isArray(timesheet?.breaks) ? timesheet.breaks : [];
  if (!breaks.length) return { ok: true };

  for (const br of breaks) {
    const start = parseDate(br.startTime);
    const end = parseDate(br.endTime);
    if (!start || !end || end <= start) return { ok: false };
    if (clockIn && start < clockIn) return { ok: false };
    if (clockOut && end > clockOut) return { ok: false };
  }

  const sorted = [...breaks]
    .map((br) => ({ start: parseDate(br.startTime), end: parseDate(br.endTime) }))
    .filter((br) => br.start && br.end)
    .sort((a, b) => a.start - b.start);

  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].start < sorted[i - 1].end) return { ok: false };
  }

  return { ok: true };
}

/**
 * Fingerprint of payroll-sensitive fields for ack invalidation.
 */
function computeHoursFingerprint(timesheet) {
  const breaks = (Array.isArray(timesheet?.breaks) ? timesheet.breaks : [])
    .map((br) => ({
      startTime: br.startTime ? new Date(br.startTime).toISOString() : null,
      endTime: br.endTime ? new Date(br.endTime).toISOString() : null,
      duration: br.duration ?? null,
    }))
    .sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)));

  const payload = JSON.stringify({
    clockIn: timesheet?.clockIn ? new Date(timesheet.clockIn).toISOString() : null,
    clockOut: timesheet?.clockOut ? new Date(timesheet.clockOut).toISOString() : null,
    breaks,
  });

  return crypto.createHash('sha256').update(payload).digest('hex');
}

function isAckStale(timesheet) {
  if (!timesheet?.participantAcknowledgement?.signedAt) return false;
  const stored = timesheet.acknowledgementFingerprint;
  if (!stored) return false;
  return stored !== computeHoursFingerprint(timesheet);
}

/**
 * @param {object} timesheet
 * @param {object[]} notes
 * @param {{ lateHours?: number, overdueHours?: number, noteRequired?: boolean }|null} policy
 */
function computeComplianceState(timesheet, notes = [], policy = null) {
  const noteList = Array.isArray(notes) ? notes : [];
  const lockedNotes = noteList.filter((n) => LOCKED_NOTE_STATUSES.includes(n.status));
  const draftNotes = noteList.filter((n) => n.status === 'draft');
  const lockedNoteIds = lockedNotes.map((n) => String(n._id || n.id));

  const hasAck = Boolean(timesheet?.participantAcknowledgement?.signedAt);
  const hasLockedNote = lockedNoteIds.length > 0;
  const draftNoteCount = draftNotes.length;
  const breakCheck = validateBreaks(timesheet);
  const breaksOk = breakCheck.ok;
  const ackStale = isAckStale(timesheet);

  const lateHours = Number(policy?.lateHours ?? process.env.CARE_RECORD_NOTE_LATE_HOURS) || DEFAULT_LATE_HOURS;
  const overdueHours =
    Number(policy?.overdueHours ?? process.env.CARE_RECORD_NOTE_OVERDUE_HOURS) || DEFAULT_OVERDUE_HOURS;

  const clockOut = parseDate(timesheet?.clockOut);
  let noteLate = false;
  let noteOverdue = false;

  if (clockOut) {
    const now = Date.now();
    const lateMs = lateHours * 3600 * 1000;
    const overdueMs = overdueHours * 3600 * 1000;
    const earliestSubmit = lockedNotes
      .map((n) => parseDate(n.submittedAt || n.lockedAt || n.createdAt))
      .filter(Boolean)
      .sort((a, b) => a - b)[0];

    if (earliestSubmit) {
      noteLate = earliestSubmit.getTime() - clockOut.getTime() > lateMs;
    } else if (timesheet?.status !== 'draft') {
      const age = now - clockOut.getTime();
      noteLate = age > lateMs;
      noteOverdue = age > overdueMs;
    }
  }

  for (const n of lockedNotes) {
    if (n.isLateEntry) noteLate = true;
  }

  const blockers = [];
  const warnings = [];
  const status = timesheet?.status;

  if (status === 'approved') {
    blockers.push(blocker(COMPLIANCE_BLOCKERS.ALREADY_APPROVED));
  } else if (!APPROVABLE_TIMESHEET_STATUSES.includes(status)) {
    blockers.push(blocker(COMPLIANCE_BLOCKERS.INVALID_STATUS));
  }

  if (!hasAck) {
    blockers.push(blocker(COMPLIANCE_BLOCKERS.ACK_REQUIRED));
  } else if (ackStale) {
    blockers.push(blocker(COMPLIANCE_BLOCKERS.ACK_STALE));
  }

  if (!breaksOk) {
    blockers.push(blocker(COMPLIANCE_BLOCKERS.BREAKS_INVALID));
  }

  const noteRequired =
    policy?.noteRequired != null ? Boolean(policy.noteRequired) : isNoteRequiredBeforeApprove();
  const strict = isStrictApproveEnabled();

  if (!hasLockedNote) {
    if (strict && noteRequired) {
      blockers.push(blocker(COMPLIANCE_BLOCKERS.NOTE_REQUIRED));
    } else {
      warnings.push(warning(COMPLIANCE_WARNINGS.NOTE_MISSING_WARN));
    }
  }

  if (hasLockedNote && draftNoteCount > 0) {
    warnings.push(warning(COMPLIANCE_WARNINGS.DRAFT_NOTES_PRESENT));
  }
  if (noteLate) warnings.push(warning(COMPLIANCE_WARNINGS.NOTE_LATE));
  if (noteOverdue) warnings.push(warning(COMPLIANCE_WARNINGS.NOTE_OVERDUE));

  const canApprove = blockers.length === 0;

  return {
    hasAck,
    hasLockedNote,
    lockedNoteIds,
    draftNoteCount,
    noteLate,
    noteOverdue,
    breaksOk,
    ackStale,
    warnings,
    blockers,
    canApprove,
  };
}

/**
 * Apply force-without-note override rules onto a compliance state.
 * Returns { compliance, forceApplied } or throws via AppError-shaped codes for caller.
 */
function applyForceOverride(compliance, { forceWithoutNote, forceReason, user } = {}) {
  if (!forceWithoutNote) {
    return { compliance, forceApplied: false };
  }

  if (!canForceApproveTimesheet(user)) {
    return {
      compliance: {
        ...compliance,
        blockers: [
          ...compliance.blockers.filter((b) => b.code !== COMPLIANCE_BLOCKERS.NOTE_REQUIRED),
          blocker(COMPLIANCE_BLOCKERS.FORCE_NOT_PERMITTED),
        ],
        canApprove: false,
      },
      forceApplied: false,
    };
  }

  const reason = String(forceReason || '').trim();
  if (!reason) {
    return {
      compliance: {
        ...compliance,
        blockers: [
          ...compliance.blockers.filter((b) => b.code !== COMPLIANCE_BLOCKERS.NOTE_REQUIRED),
          blocker(COMPLIANCE_BLOCKERS.FORCE_REASON_REQUIRED),
        ],
        canApprove: false,
      },
      forceApplied: false,
    };
  }

  const remaining = compliance.blockers.filter((b) => b.code !== COMPLIANCE_BLOCKERS.NOTE_REQUIRED);
  return {
    compliance: {
      ...compliance,
      blockers: remaining,
      canApprove: remaining.length === 0,
    },
    forceApplied: true,
    forceReason: reason.slice(0, 500),
  };
}

function buildComplianceSnapshot(timesheet, notes, compliance, { forced = false, forceReason, policyVersion = null } = {}) {
  return {
    at: new Date(),
    hasAck: compliance.hasAck,
    lockedNoteIds: compliance.lockedNoteIds,
    noteStatuses: (notes || []).map((n) => ({
      id: String(n._id || n.id),
      status: n.status,
    })),
    blockersAtDecision: compliance.blockers,
    warningsAtDecision: compliance.warnings,
    forced: Boolean(forced),
    forceReason: forced ? forceReason || null : null,
    policyVersion: policyVersion || null,
  };
}

/** Lightweight flags for list rows */
function toListFlags(compliance) {
  if (!compliance) return null;
  return {
    hasAck: compliance.hasAck,
    hasLockedNote: compliance.hasLockedNote,
    draftNoteCount: compliance.draftNoteCount,
    noteLate: compliance.noteLate,
    noteOverdue: compliance.noteOverdue,
    canApprove: compliance.canApprove,
    blockers: compliance.blockers,
    warnings: compliance.warnings,
  };
}

module.exports = {
  LOCKED_NOTE_STATUSES,
  APPROVABLE_TIMESHEET_STATUSES,
  computeComplianceState,
  applyForceOverride,
  buildComplianceSnapshot,
  computeHoursFingerprint,
  isAckStale,
  validateBreaks,
  toListFlags,
};
