/**
 * Universal care-record access policy (timesheets + progress notes).
 *
 * Roles:
 * - worker  — authors own operational records for their shifts
 * - client  — read-only view of their completed/submitted sessions & notes
 * - admin   — organisation oversight, approval/review, no day-to-day clocking
 *
 * clientId (User) is the primary subject key; clientName is denormalized fallback only.
 */

/** Client portal hides returned and rejected sessions. */
const CLIENT_VISIBLE_TIMESHEET_STATUSES = Object.freeze([
  'submitted',
  'pending_review',
  'approved',
]);

const canForceApproveTimesheet = (user) => {
  if (!isAdmin(user)) return false;
  const perms = user.permissions;
  if (Array.isArray(perms) && perms.includes('timesheet:forceApprove')) return true;
  return String(process.env.CARE_RECORD_FORCE_APPROVE_FOR_ADMINS || 'false').toLowerCase() === 'true';
};

const CLIENT_VISIBLE_NOTE_STATUSES = Object.freeze([
  'submitted',
  'reviewed',
  'approved',
]);

/** Clients never see restricted/confidential notes unless explicitly shared. */
const CLIENT_VISIBLE_CONFIDENTIALITY = Object.freeze(['public', 'internal']);

const displayNameOf = (user) =>
  [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim().toLowerCase();

const userIdOf = (user) => String(user?.id || user?._id || '');

const isAdmin = (user) => user?.role === 'admin';
const isWorker = (user) => user?.role === 'worker';
const isClient = (user) => user?.role === 'client';

const namesMatch = (left, right) => {
  const a = String(left || '').trim().toLowerCase();
  const b = String(right || '').trim().toLowerCase();
  return Boolean(a && b && a === b);
};

const clientIdOfRecord = (record) =>
  String(record?.clientId?._id || record?.clientId || '');

const CAPABILITIES = Object.freeze({
  timesheet: {
    worker: { readOwn: true, mutateOwn: true, approve: false, readAll: false },
    client: { readOwnSessions: true, mutateOwn: false, approve: false, readAll: false },
    admin: { readOwn: false, mutateOwn: false, approve: true, readAll: true },
  },
  progressNote: {
    worker: { readOwn: true, mutateOwn: true, review: false, readAll: false },
    client: { readOwnSessions: true, mutateOwn: false, review: false, readAll: false },
    admin: { readOwn: false, mutateOwn: true, review: true, readAll: true },
  },
});

const canWorkerOwnTimesheet = (user, timesheet) => {
  if (!isWorker(user) || !timesheet) return false;
  return String(timesheet.workerId?._id || timesheet.workerId) === userIdOf(user);
};

const canClientViewTimesheet = (user, timesheet) => {
  if (!isClient(user) || !timesheet) return false;
  if (!CLIENT_VISIBLE_TIMESHEET_STATUSES.includes(timesheet.status)) return false;
  const recordClientId = clientIdOfRecord(timesheet);
  if (recordClientId) {
    return recordClientId === userIdOf(user);
  }
  // Legacy fallback for pre-clientId rows
  return namesMatch(timesheet.clientName, displayNameOf(user));
};

const canAdminTimesheet = (user) => isAdmin(user);

const canReadTimesheet = (user, timesheet) => {
  if (!user || !timesheet) return false;
  if (canAdminTimesheet(user)) return true;
  if (canWorkerOwnTimesheet(user, timesheet)) return true;
  if (canClientViewTimesheet(user, timesheet)) return true;
  return false;
};

const canMutateTimesheet = (user, timesheet) => {
  if (!user) return false;
  if (isAdmin(user)) return false;
  if (!timesheet) return isWorker(user);
  return canWorkerOwnTimesheet(user, timesheet);
};

const canApproveTimesheet = (user) => isAdmin(user);

const canWorkerOwnNote = (user, note) => {
  if (!isWorker(user) || !note) return false;
  return String(note.workerId?._id || note.workerId) === userIdOf(user);
};

const canClientViewNote = (user, note) => {
  if (!isClient(user) || !note) return false;
  if (note.archivedAt || note.discardedAt) return false;
  if (!CLIENT_VISIBLE_NOTE_STATUSES.includes(note.status)) return false;

  const explicitlyShared =
    Array.isArray(note.sharedWith) &&
    note.sharedWith.some((s) => String(s.userId) === userIdOf(user));

  if (explicitlyShared) return true;

  const level = note.confidentialityLevel || 'internal';
  if (!CLIENT_VISIBLE_CONFIDENTIALITY.includes(level)) return false;

  const recordClientId = clientIdOfRecord(note);
  if (recordClientId) {
    return recordClientId === userIdOf(user);
  }
  return namesMatch(note.clientName, displayNameOf(user));
};

const canReadProgressNote = (user, note) => {
  if (!user || !note) return false;
  if (isAdmin(user)) return true;
  if (canWorkerOwnNote(user, note)) return true;
  if (canClientViewNote(user, note)) return true;
  return false;
};

const canMutateProgressNote = (user, note) => {
  if (!user) return false;
  if (isClient(user)) return false;
  if (isAdmin(user)) return true;
  if (!note) return isWorker(user);
  return canWorkerOwnNote(user, note);
};

const canReviewProgressNote = (user) => isAdmin(user);

const clientTimesheetListFilter = (user) => {
  const id = user._id || user.id;
  const name = displayNameOf(user);
  return {
    status: { $in: [...CLIENT_VISIBLE_TIMESHEET_STATUSES] },
    $or: [
      { clientId: id },
      ...(name
        ? [{ clientId: null, clientName: new RegExp(`^${escapeRegex(name)}$`, 'i') }]
        : []),
    ],
  };
};

const clientProgressNoteListFilter = (user) => {
  const id = user._id || user.id;
  const name = displayNameOf(user);
  return {
    status: { $in: [...CLIENT_VISIBLE_NOTE_STATUSES] },
    confidentialityLevel: { $in: [...CLIENT_VISIBLE_CONFIDENTIALITY] },
    archivedAt: null,
    discardedAt: null,
    $or: [
      { clientId: id },
      ...(name
        ? [{ clientId: null, clientName: new RegExp(`^${escapeRegex(name)}$`, 'i') }]
        : []),
    ],
  };
};

function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = {
  CAPABILITIES,
  CLIENT_VISIBLE_TIMESHEET_STATUSES,
  CLIENT_VISIBLE_NOTE_STATUSES,
  CLIENT_VISIBLE_CONFIDENTIALITY,
  displayNameOf,
  userIdOf,
  isAdmin,
  isWorker,
  isClient,
  namesMatch,
  clientIdOfRecord,
  canReadTimesheet,
  canMutateTimesheet,
  canApproveTimesheet,
  canForceApproveTimesheet,
  canWorkerOwnTimesheet,
  canClientViewTimesheet,
  canReadProgressNote,
  canMutateProgressNote,
  canWorkerOwnNote,
  canClientViewNote,
  canReviewProgressNote,
  clientTimesheetListFilter,
  clientProgressNoteListFilter,
};
