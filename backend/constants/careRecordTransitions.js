/**
 * Shared lifecycle transition tables for timesheets and progress notes.
 */

const TIMESHEET_TRANSITIONS = Object.freeze({
  draft: Object.freeze(['submitted']),
  returned: Object.freeze(['submitted']),
  submitted: Object.freeze(['approved', 'returned', 'rejected']),
  pending_review: Object.freeze(['approved', 'returned', 'rejected']),
  approved: Object.freeze([]),
  rejected: Object.freeze([]),
});

const NOTE_TRANSITIONS = Object.freeze({
  draft: Object.freeze(['submitted', 'archived']),
  submitted: Object.freeze(['approved', 'draft']), // return → draft
  reviewed: Object.freeze(['approved', 'draft']), // legacy
  approved: Object.freeze(['archived']),
  archived: Object.freeze([]),
});

function canTransition(table, from, to) {
  const allowed = table[from];
  if (!allowed) return false;
  return allowed.includes(to);
}

function assertTransition(table, from, to, AppError) {
  if (canTransition(table, from, to)) return;
  const err = new AppError(
    `Invalid status transition from '${from}' to '${to}'`,
    400,
    undefined,
    true,
    'INVALID_TRANSITION',
  );
  throw err;
}

module.exports = {
  TIMESHEET_TRANSITIONS,
  NOTE_TRANSITIONS,
  canTransition,
  assertTransition,
};
