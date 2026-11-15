/**
 * Role-aware in-app notifications for timesheet + progress-note lifecycle.
 * Soft-fails via NotificationService.notifyCareRecordEvent.
 */

const NotificationService = require('./notificationService');
const { canClientViewNote } = require('../utils/careRecordAccess');

const clientIdOf = (record) =>
  String(record?.clientId?._id || record?.clientId || '') || null;

const workerIdOf = (record) =>
  String(record?.workerId?._id || record?.workerId || '') || null;

const shortLabel = (id) => {
  const value = String(id || '');
  if (value.length <= 8) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
};

const timesheetIdOf = (record) =>
  String(record?.timesheetId?._id || record?.timesheetId || '') || null;

async function notifyAdmins(payload, excludeRecipientIds = []) {
  const adminIds = await NotificationService.listAdminRecipientIds();
  return NotificationService.notifyCareRecordEvent({
    ...payload,
    recipients: adminIds,
    excludeRecipientIds,
  });
}

async function notifyClientIfAllowed(clientUserId, eventKind, payload, excludeRecipientIds = []) {
  if (!clientUserId) return { success: true, created: 0 };
  const allowed = await NotificationService.shouldNotifyClient(clientUserId, eventKind);
  if (!allowed) return { success: true, created: 0, skipped: 'prefs' };
  return NotificationService.notifyCareRecordEvent({
    ...payload,
    recipients: [clientUserId],
    excludeRecipientIds,
  });
}

async function notifyWorker(workerUserId, payload, excludeRecipientIds = []) {
  if (!workerUserId) return { success: true, created: 0 };
  return NotificationService.notifyCareRecordEvent({
    ...payload,
    recipients: [workerUserId],
    excludeRecipientIds,
  });
}

const CareRecordNotificationService = {
  async onTimesheetSubmitted(timesheet, actorId) {
    const timesheetId = timesheet?._id;
    const clientId = clientIdOf(timesheet);
    const base = {
      type: 'timesheet-update',
      resourceType: 'timesheet',
      resourceId: timesheetId,
      action: 'timesheet_submitted',
      priority: 'high',
      title: 'Timesheet submitted',
      message: `A support session (${shortLabel(timesheetId)}) was submitted and needs acknowledgement.`,
    };
    await notifyAdmins({
      ...base,
      title: 'Timesheet ready for review',
      message: `Timesheet ${shortLabel(timesheetId)} was submitted and is awaiting acknowledgement/approval.`,
    }, [actorId]);
    await notifyClientIfAllowed(clientId, 'timesheet', {
      ...base,
      title: 'Session ready to acknowledge',
      message: 'A support session was submitted for you. Please acknowledge it when ready.',
    }, [actorId]);
  },

  async onTimesheetAcknowledged(timesheet, actorId) {
    const timesheetId = timesheet?._id;
    const workerId = workerIdOf(timesheet);
    const base = {
      type: 'timesheet-update',
      resourceType: 'timesheet',
      resourceId: timesheetId,
      action: 'timesheet_acknowledged',
      priority: 'normal',
    };
    await notifyWorker(workerId, {
      ...base,
      title: 'Session acknowledged',
      message: `Your timesheet ${shortLabel(timesheetId)} was acknowledged by the participant.`,
    }, [actorId]);
    await notifyAdmins({
      ...base,
      title: 'Timesheet ready to approve',
      message: `Timesheet ${shortLabel(timesheetId)} is acknowledged and can be approved.`,
    }, [actorId]);
  },

  async onTimesheetApproved(timesheet, actorId) {
    const timesheetId = timesheet?._id;
    const workerId = workerIdOf(timesheet);
    const clientId = clientIdOf(timesheet);
    const base = {
      type: 'timesheet-update',
      resourceType: 'timesheet',
      resourceId: timesheetId,
      action: 'timesheet_approved',
      priority: 'normal',
      adminId: actorId,
    };
    await notifyWorker(workerId, {
      ...base,
      title: 'Timesheet approved',
      message: `Your timesheet ${shortLabel(timesheetId)} was approved.`,
    }, [actorId]);
    await notifyClientIfAllowed(clientId, 'timesheet', {
      ...base,
      title: 'Session approved',
      message: `Your support session (${shortLabel(timesheetId)}) was approved.`,
    }, [actorId]);
  },

  async onTimesheetRejected(timesheet, actorId, rejectionReason) {
    const timesheetId = timesheet?._id;
    const workerId = workerIdOf(timesheet);
    const reason = rejectionReason ? String(rejectionReason).slice(0, 200) : '';
    await notifyWorker(workerId, {
      type: 'timesheet-update',
      resourceType: 'timesheet',
      resourceId: timesheetId,
      action: 'timesheet_rejected',
      priority: 'high',
      adminId: actorId,
      title: 'Timesheet rejected',
      message: reason
        ? `Your timesheet ${shortLabel(timesheetId)} was rejected. Reason: ${reason}`
        : `Your timesheet ${shortLabel(timesheetId)} was rejected.`,
    }, [actorId]);
  },

  async onTimesheetReturned(timesheet, actorId, returnReason) {
    const timesheetId = timesheet?._id;
    const workerId = workerIdOf(timesheet);
    const reason = returnReason ? String(returnReason).slice(0, 200) : '';
    await notifyWorker(workerId, {
      type: 'timesheet-update',
      resourceType: 'timesheet',
      resourceId: timesheetId,
      action: 'timesheet_returned',
      priority: 'high',
      adminId: actorId,
      title: 'Timesheet returned',
      message: reason
        ? `Your timesheet ${shortLabel(timesheetId)} was returned for revision. Reason: ${reason}`
        : `Your timesheet ${shortLabel(timesheetId)} was returned for revision.`,
    }, [actorId]);
  },

  async onProgressNoteSubmitted(note, actorId) {
    const noteId = note?._id;
    await notifyAdmins({
      type: 'progress-note-update',
      resourceType: 'progressNote',
      resourceId: noteId,
      timesheetId: timesheetIdOf(note),
      action: 'progress_note_submitted',
      priority: 'high',
      title: 'Progress note ready for review',
      message: `Progress note ${shortLabel(noteId)} was submitted and is awaiting review.`,
    }, [actorId]);
  },

  async onProgressNoteApproved(note, actorId) {
    const noteId = note?._id;
    const workerId = workerIdOf(note);
    const clientId = clientIdOf(note);
    const base = {
      type: 'progress-note-update',
      resourceType: 'progressNote',
      resourceId: noteId,
      timesheetId: timesheetIdOf(note),
      action: 'progress_note_approved',
      priority: 'normal',
      adminId: actorId,
    };
    await notifyWorker(workerId, {
      ...base,
      title: 'Progress note approved',
      message: `Your progress note ${shortLabel(noteId)} was approved.`,
    }, [actorId]);
    await notifyClientIfAllowed(clientId, 'progressNote', {
      ...base,
      title: 'Progress note approved',
      message: `A progress note for your care (${shortLabel(noteId)}) was approved.`,
    }, [actorId]);
  },

  async onProgressNoteReturned(note, actorId, comment) {
    const noteId = note?._id;
    const workerId = workerIdOf(note);
    const reason = comment ? String(comment).slice(0, 200) : '';
    await notifyWorker(workerId, {
      type: 'progress-note-update',
      resourceType: 'progressNote',
      resourceId: noteId,
      timesheetId: timesheetIdOf(note),
      action: 'progress_note_returned',
      priority: 'high',
      adminId: actorId,
      title: 'Progress note returned',
      message: reason
        ? `Progress note ${shortLabel(noteId)} was returned for revision. ${reason}`
        : `Progress note ${shortLabel(noteId)} was returned for revision.`,
    }, [actorId]);
  },

  async onProgressNoteAddendum(note, actorId) {
    const noteId = note?._id;
    const clientId = clientIdOf(note);
    if (!clientId) return;
    // Only notify when the note would be visible to the client
    const visible = canClientViewNote({ role: 'client', id: clientId, _id: clientId }, note);
    if (!visible) return;
    await notifyClientIfAllowed(clientId, 'progressNote', {
      type: 'progress-note-update',
      resourceType: 'progressNote',
      resourceId: noteId,
      timesheetId: timesheetIdOf(note),
      action: 'progress_note_addendum',
      priority: 'normal',
      title: 'Progress note updated',
      message: `An addendum was added to a progress note on your care record (${shortLabel(noteId)}).`,
    }, [actorId]);
  },

  async onMissingNoteReminder(timesheet, { hours, dedupeKey } = {}) {
    const timesheetId = timesheet?._id;
    const workerId = workerIdOf(timesheet);
    return notifyWorker(workerId, {
      type: 'timesheet-update',
      resourceType: 'timesheet',
      resourceId: timesheetId,
      action: 'missing_note_reminder',
      priority: hours >= 24 ? 'high' : 'normal',
      title: 'Progress note needed',
      message: `Please write a progress note for session ${shortLabel(timesheetId)} (clocked out ${hours}h+ ago).`,
      dedupeKey: dedupeKey || `missing_note:${timesheetId}:${hours}`,
    });
  },

  async onIncidentSlaBreach(note) {
    const noteId = note?._id;
    await notifyAdmins({
      type: 'progress-note-update',
      resourceType: 'progressNote',
      resourceId: noteId,
      timesheetId: timesheetIdOf(note),
      action: 'incident_sla_breach',
      priority: 'urgent',
      title: 'Incident SLA breached',
      message: `Incident progress note ${shortLabel(noteId)} passed its reporting SLA.`,
    });
  },

  async onProgressNoteCorrectionRequested(note, actorId, reason) {
    const noteId = note?._id;
    const workerId = workerIdOf(note);
    const snippet = reason ? String(reason).slice(0, 200) : '';
    const base = {
      type: 'progress-note-update',
      resourceType: 'progressNote',
      resourceId: noteId,
      timesheetId: timesheetIdOf(note),
      action: 'progress_note_correction_requested',
      priority: 'high',
    };
    await notifyWorker(workerId, {
      ...base,
      title: 'Correction requested',
      message: snippet
        ? `A correction was requested on progress note ${shortLabel(noteId)}. ${snippet}`
        : `A correction was requested on progress note ${shortLabel(noteId)}.`,
    }, [actorId]);
    await notifyAdmins({
      ...base,
      title: 'Progress note correction requested',
      message: `Correction requested on progress note ${shortLabel(noteId)}.`,
      adminId: actorId,
    }, [actorId]);
  },
};

module.exports = CareRecordNotificationService;
