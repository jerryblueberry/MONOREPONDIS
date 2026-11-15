/**
 * NDIS claim-ready evidence helpers for timesheets (support logs).
 */

const mongoose = require('mongoose');
const Timesheet = require('../models/TimeSheet/time-sheet-model');
const ProgressNote = require('../models/ProgressNote/progress-note-model');
const Job = require('../models/job-model');
const AuditService = require('./auditService');
const CareRecordNotificationService = require('./careRecordNotificationService');
const AppError = require('../utils/appError');
const access = require('../utils/careRecordAccess');
const { resolveClientSubject } = require('../utils/careRecordSubject');
const {
  COMPLIANCE_BLOCKERS,
  blocker,
} = require('../constants/careRecordBlockers');
const {
  computeComplianceState,
  applyForceOverride,
  buildComplianceSnapshot,
  computeHoursFingerprint,
  toListFlags,
} = require('./careRecordIntegrityService');
const {
  TIMESHEET_TRANSITIONS,
  assertTransition,
} = require('../constants/careRecordTransitions');

let getActivePolicyCached = null;
async function resolvePolicyVersion() {
  try {
    if (!getActivePolicyCached) {
      // Lazy load — CareRecordPolicy arrives in Phase 4; null is fine until then.
      // eslint-disable-next-line global-require
      const policyService = require('./careRecordPolicyService');
      getActivePolicyCached = policyService.getActivePolicy;
    }
    const policy = await getActivePolicyCached();
    return policy?.version || policy?.policyVersion || null;
  } catch {
    return null;
  }
}

function appendStatusHistory(timesheet, { from, to, by, reason, fieldDiff }) {
  if (!Array.isArray(timesheet.statusHistory)) timesheet.statusHistory = [];
  timesheet.statusHistory.push({
    from,
    to,
    by,
    at: new Date(),
    reason: reason ? String(reason).slice(0, 500) : undefined,
    fieldDiff: fieldDiff || undefined,
  });
}

function buildFieldDiff(before, after) {
  const keys = ['clockIn', 'clockOut', 'breaks', 'totalHours', 'totalPay'];
  const diff = {};
  for (const key of keys) {
    const a = JSON.stringify(before?.[key] ?? null);
    const b = JSON.stringify(after?.[key] ?? null);
    if (a !== b) {
      diff[key] = { from: before?.[key] ?? null, to: after?.[key] ?? null };
    }
  }
  return Object.keys(diff).length ? diff : undefined;
}

const withTransaction = async (work) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    session.endSession();
  }
};

async function bindSubjectFields(payload, { requireConsent = true } = {}) {
  const { clientId, jobId, supportCategory, supportItemCode, clientName } = payload;
  let subject = null;
  let job = null;

  if (jobId) {
    if (!mongoose.Types.ObjectId.isValid(String(jobId))) {
      throw new AppError('Invalid jobId', 400, undefined, true, 'VALIDATION_FAILED');
    }
    job = await Job.findById(jobId)
      .populate({ path: 'clientProfile', select: 'user ndisNumber' })
      .populate({ path: 'employer', select: 'firstName lastName email role' });
    if (!job) {
      throw new AppError('Job not found', 404, undefined, true, 'NOT_FOUND');
    }
  }

  const resolvedClientId =
    clientId ||
    job?.clientProfile?.user ||
    (job?.employer?.role === 'client' ? job.employer._id : null);

  if (resolvedClientId) {
    subject = await resolveClientSubject(resolvedClientId, { requireConsent });
  }

  const categoryFromJob = job?.supportDetails?.categories?.[0];

  return {
    clientId: subject?.clientId || undefined,
    clientName: subject?.clientName || (typeof clientName === 'string' ? clientName.trim() : undefined),
    ndisNumber: subject?.ndisNumber,
    jobId: job?._id || undefined,
    supportCategory: supportCategory || categoryFromJob || undefined,
    supportItemCode: supportItemCode || undefined,
  };
}

/**
 * Clients a worker may support: hired/shortlisted jobs + prior timesheet clients.
 */
async function listWorkerSupportClients(workerId) {
  const workerOid = new mongoose.Types.ObjectId(String(workerId));

  const jobs = await Job.find({
    applicants: {
      $elemMatch: {
        worker: workerOid,
        status: { $in: ['hired', 'shortlisted'] },
      },
    },
  })
    .select('title status supportDetails clientProfile employer')
    .populate({ path: 'clientProfile', select: 'user ndisNumber' })
    .populate({ path: 'employer', select: 'firstName lastName email role' })
    .limit(100)
    .lean();

  const byId = new Map();

  for (const job of jobs) {
    const clientUserId =
      job.clientProfile?.user ||
      (job.employer?.role === 'client' ? job.employer._id : null);
    if (!clientUserId) continue;

    const id = String(clientUserId);
    if (!byId.has(id)) {
      try {
        const subject = await resolveClientSubject(clientUserId, { requireConsent: false });
        byId.set(id, {
          clientId: subject.clientId,
          clientName: subject.clientName,
          ndisNumber: subject.ndisNumber,
          supportCategory: job.supportDetails?.categories?.[0] || null,
          jobId: job._id,
          source: 'job',
        });
      } catch {
        // skip unresolved
      }
    }
  }

  const prior = await Timesheet.find({
    workerId: workerOid,
    clientId: { $ne: null },
  })
    .select('clientId clientName ndisNumber supportCategory')
    .sort({ clockIn: -1 })
    .limit(50)
    .lean();

  for (const row of prior) {
    const id = String(row.clientId);
    if (!byId.has(id)) {
      byId.set(id, {
        clientId: row.clientId,
        clientName: row.clientName,
        ndisNumber: row.ndisNumber,
        supportCategory: row.supportCategory || null,
        jobId: null,
        source: 'history',
      });
    }
  }

  return [...byId.values()];
}

/**
 * Preflight / dry-run eligibility without mutating.
 */
async function getApprovalEligibility(timesheetId, { forceWithoutNote = false, forceReason, user } = {}) {
  const timesheet = await Timesheet.findById(timesheetId).lean();
  if (!timesheet) {
    throw new AppError('Timesheet not found', 404, undefined, true, 'NOT_FOUND');
  }
  const notes = await ProgressNote.find({ timesheetId: timesheet._id })
    .select('status submittedAt lockedAt createdAt isLateEntry')
    .lean();
  let compliance = computeComplianceState(timesheet, notes);
  const override = applyForceOverride(compliance, { forceWithoutNote, forceReason, user });
  compliance = override.compliance;
  return {
    timesheetId: String(timesheet._id),
    compliance: toListFlags(compliance),
    canApprove: compliance.canApprove,
    forceApplied: override.forceApplied,
  };
}

async function approveTimesheet(
  user,
  timesheetId,
  { forceWithoutNote = false, forceReason = null, dryRun = false, req = null } = {},
) {
  if (!access.canApproveTimesheet(user)) {
    throw new AppError('Only admins can approve timesheets', 403, undefined, true, 'NOT_AUTHORIZED');
  }

  const timesheet = await Timesheet.findById(timesheetId);
  if (!timesheet) {
    throw new AppError('Timesheet not found', 404, undefined, true, 'NOT_FOUND');
  }

  const notes = await ProgressNote.find({ timesheetId: timesheet._id })
    .select('status submittedAt lockedAt createdAt isLateEntry')
    .lean();

  let compliance = computeComplianceState(timesheet, notes);
  const override = applyForceOverride(compliance, {
    forceWithoutNote,
    forceReason,
    user,
  });
  compliance = override.compliance;

  if (!compliance.canApprove) {
    const primary = compliance.blockers[0] || blocker(COMPLIANCE_BLOCKERS.INVALID_STATUS);
    const err = new AppError(primary.message, 400, undefined, true, primary.code);
    err.blockers = compliance.blockers;
    err.warnings = compliance.warnings;
    throw err;
  }

  if (dryRun) {
    return {
      timesheet,
      warnings: compliance.warnings.map((w) => w.message),
      blockers: [],
      compliance: toListFlags(compliance),
      dryRun: true,
      forced: override.forceApplied,
    };
  }

  const actorId = access.userIdOf(user);
  const previousStatus = timesheet.status;
  const policyVersion = await resolvePolicyVersion();
  const snapshot = buildComplianceSnapshot(timesheet, notes, compliance, {
    forced: override.forceApplied,
    forceReason: override.forceReason,
    policyVersion,
  });

  const updated = await withTransaction(async (session) => {
    const atomic = await Timesheet.findOneAndUpdate(
      {
        _id: timesheet._id,
        status: { $in: ['submitted', 'pending_review'] },
      },
      {
        $set: {
          status: 'approved',
          approvedBy: actorId,
          approvedAt: new Date(),
          updatedBy: actorId,
          complianceSnapshot: snapshot,
        },
        $push: {
          statusHistory: {
            from: previousStatus,
            to: 'approved',
            by: actorId,
            at: new Date(),
            reason: override.forceApplied ? override.forceReason : undefined,
          },
        },
      },
      { new: true, session },
    );

    if (!atomic) {
      throw new AppError(
        blocker(COMPLIANCE_BLOCKERS.INVALID_TRANSITION).message,
        409,
        undefined,
        true,
        COMPLIANCE_BLOCKERS.INVALID_TRANSITION,
      );
    }

    await AuditService.logTimesheetAction({
      entityId: atomic._id,
      action: 'approved',
      createdBy: actorId,
      subjectUserId: atomic.workerId,
      description: `Timesheet ${atomic._id} approved${override.forceApplied ? ' (forced without note)' : ''}`,
      changes: {
        status: { from: previousStatus, to: 'approved' },
        forced: override.forceApplied,
        forceReason: override.forceReason || null,
        complianceSnapshot: snapshot,
      },
      session,
      failClosed: true,
      req: req || null,
    });

    return atomic;
  });

  void CareRecordNotificationService.onTimesheetApproved(updated, actorId);

  return {
    timesheet: updated,
    warnings: compliance.warnings.map((w) => w.message),
    compliance: toListFlags(compliance),
    forced: override.forceApplied,
  };
}

/**
 * Return for worker resubmission (writable returned status).
 */
async function returnTimesheet(user, timesheetId, returnReason, { req = null } = {}) {
  if (!access.canApproveTimesheet(user)) {
    throw new AppError('Only admins can return timesheets', 403, undefined, true, 'NOT_AUTHORIZED');
  }
  if (!returnReason || !String(returnReason).trim()) {
    throw new AppError('Return reason is required', 400, undefined, true, 'VALIDATION_FAILED');
  }

  const timesheet = await Timesheet.findById(timesheetId);
  if (!timesheet) {
    throw new AppError('Timesheet not found', 404, undefined, true, 'NOT_FOUND');
  }

  assertTransition(TIMESHEET_TRANSITIONS, timesheet.status, 'returned', AppError);

  const actorId = access.userIdOf(user);
  const previous = timesheet.status;
  const reason = String(returnReason).slice(0, 500);

  const updated = await withTransaction(async (session) => {
    timesheet.status = 'returned';
    timesheet.returnReason = reason;
    timesheet.returnedBy = actorId;
    timesheet.returnedAt = new Date();
    timesheet.updatedBy = actorId;
    appendStatusHistory(timesheet, { from: previous, to: 'returned', by: actorId, reason });
    await timesheet.save({ session });

    await AuditService.logTimesheetAction({
      entityId: timesheet._id,
      action: 'returned',
      createdBy: actorId,
      subjectUserId: timesheet.workerId,
      description: `Timesheet ${timesheet._id} returned to worker`,
      changes: {
        status: { from: previous, to: 'returned' },
        returnReason: reason,
      },
      session,
      failClosed: true,
      req,
    });

    return timesheet;
  });

  void CareRecordNotificationService.onTimesheetReturned(updated, actorId, reason);

  return { timesheet: updated };
}

/**
 * Terminal reject — non-resubmittable (duplicate/fraud/void).
 */
async function rejectTimesheet(
  user,
  timesheetId,
  rejectionReason,
  { req = null, rejectionReasonCode = 'other', mode = 'return' } = {},
) {
  if (!access.canApproveTimesheet(user)) {
    throw new AppError('Only admins can reject timesheets', 403, undefined, true, 'NOT_AUTHORIZED');
  }
  if (!rejectionReason || !String(rejectionReason).trim()) {
    throw new AppError('Rejection reason is required', 400, undefined, true, 'VALIDATION_FAILED');
  }

  // Default admin "reject" maps to return (resubmittable). Terminal close uses mode='reject'.
  if (mode !== 'reject') {
    return returnTimesheet(user, timesheetId, rejectionReason, { req });
  }

  const timesheet = await Timesheet.findById(timesheetId);
  if (!timesheet) {
    throw new AppError('Timesheet not found', 404, undefined, true, 'NOT_FOUND');
  }

  assertTransition(TIMESHEET_TRANSITIONS, timesheet.status, 'rejected', AppError);

  const actorId = access.userIdOf(user);
  const previous = timesheet.status;
  const reason = String(rejectionReason).slice(0, 500);
  const code = ['duplicate', 'fraud', 'void', 'other'].includes(rejectionReasonCode)
    ? rejectionReasonCode
    : 'other';

  const updated = await withTransaction(async (session) => {
    timesheet.status = 'rejected';
    timesheet.rejectionReason = reason;
    timesheet.rejectionReasonCode = code;
    timesheet.rejectedBy = actorId;
    timesheet.rejectedAt = new Date();
    timesheet.updatedBy = actorId;
    appendStatusHistory(timesheet, { from: previous, to: 'rejected', by: actorId, reason });
    await timesheet.save({ session });

    await AuditService.logTimesheetAction({
      entityId: timesheet._id,
      action: 'rejected',
      createdBy: actorId,
      subjectUserId: timesheet.workerId,
      description: `Timesheet ${timesheet._id} rejected (terminal)`,
      changes: {
        status: { from: previous, to: 'rejected' },
        rejectionReason: reason,
        rejectionReasonCode: code,
      },
      session,
      failClosed: true,
      req,
    });

    return timesheet;
  });

  void CareRecordNotificationService.onTimesheetRejected(
    updated,
    access.userIdOf(user),
    updated.rejectionReason,
  );

  return { timesheet: updated };
}

async function bulkApproveTimesheets(
  user,
  timesheetIds,
  { forceWithoutNote = false, forceReason = null, dryRun = false, req = null } = {},
) {
  if (!access.canApproveTimesheet(user)) {
    throw new AppError('Only admins can approve timesheets', 403, undefined, true, 'NOT_AUTHORIZED');
  }
  if (!Array.isArray(timesheetIds) || !timesheetIds.length) {
    throw new AppError('timesheetIds array is required', 400, undefined, true, 'VALIDATION_FAILED');
  }

  const approved = [];
  const blocked = [];
  const forced = [];

  for (const id of timesheetIds) {
    try {
      const result = await approveTimesheet(user, id, {
        forceWithoutNote,
        forceReason,
        dryRun,
        req,
      });
      if (result.forced) {
        forced.push({ id, warnings: result.warnings, compliance: result.compliance });
      } else {
        approved.push({ id, warnings: result.warnings, compliance: result.compliance });
      }
    } catch (error) {
      blocked.push({
        id,
        blockers: error.blockers || [{ code: error.code, message: error.message }],
        message: error.message,
        code: error.code,
      });
    }
  }

  return {
    dryRun: Boolean(dryRun),
    approved,
    blocked,
    forced,
    modifiedCount: dryRun ? 0 : approved.length + forced.length,
  };
}

async function acknowledgeTimesheet(user, timesheetId, ackPayload) {
  const timesheet = await Timesheet.findById(timesheetId);
  if (!timesheet) {
    throw new AppError('Timesheet not found', 404, undefined, true, 'NOT_FOUND');
  }

  const isOwnerClient =
    access.isClient(user) &&
    String(timesheet.clientId) === access.userIdOf(user);
  const isAdmin = access.isAdmin(user);
  const isWorkerOwner = access.canWorkerOwnTimesheet(user, timesheet);

  // Client signs their own; worker/admin may capture on behalf (typed/otp) for nominee flows
  if (!isOwnerClient && !isAdmin && !isWorkerOwner) {
    throw new AppError('Not authorized to acknowledge this timesheet', 403, undefined, true, 'NOT_AUTHORIZED');
  }

  const { signedByRole, signatureMethod, signerName, evidenceRef } = ackPayload || {};
  if (!signedByRole || !signatureMethod || !signerName) {
    throw new AppError(
      'signedByRole, signatureMethod and signerName are required',
      400,
      undefined,
      true,
      'VALIDATION_FAILED',
    );
  }

  const actorId = access.userIdOf(user);
  const fingerprint = computeHoursFingerprint(timesheet);
  const updated = await withTransaction(async (session) => {
    timesheet.participantAcknowledgement = {
      signedByRole,
      signatureMethod,
      signerName: String(signerName).slice(0, 200),
      evidenceRef: evidenceRef ? String(evidenceRef).slice(0, 100000) : undefined,
      signedAt: new Date(),
      capturedBy: actorId,
    };
    timesheet.acknowledgementFingerprint = fingerprint;
    timesheet.updatedBy = actorId;
    await timesheet.save({ session });

    await AuditService.logTimesheetAction({
      entityId: timesheet._id,
      action: 'acknowledged',
      createdBy: actorId,
      subjectUserId: timesheet.workerId,
      description: `Timesheet ${timesheet._id} participant acknowledgment captured`,
      changes: {
        signedByRole,
        signatureMethod,
        acknowledgementFingerprint: fingerprint,
      },
      session,
      failClosed: true,
    });

    return timesheet;
  });

  void CareRecordNotificationService.onTimesheetAcknowledged(updated, actorId);

  return { timesheet: updated };
}

/**
 * Clear ack when payroll-sensitive fields change after signature.
 */
function clearAcknowledgementIfStale(timesheet) {
  if (!timesheet?.participantAcknowledgement?.signedAt) return false;
  if (!timesheet.acknowledgementFingerprint) return false;
  if (timesheet.acknowledgementFingerprint === computeHoursFingerprint(timesheet)) return false;
  timesheet.participantAcknowledgement = undefined;
  timesheet.acknowledgementFingerprint = undefined;
  return true;
}

/**
 * Worker submit from draft|returned → submitted with field-level changelog.
 */
async function submitTimesheetForReview(user, timesheet, { req = null, previousSnapshot = null } = {}) {
  if (!access.canWorkerOwnTimesheet(user, timesheet) && !access.isAdmin(user)) {
    throw new AppError('Not authorized', 403, undefined, true, 'NOT_AUTHORIZED');
  }
  if (timesheet.status === 'rejected') {
    throw new AppError(
      'Rejected timesheets cannot be resubmitted',
      400,
      undefined,
      true,
      'INVALID_TRANSITION',
    );
  }
  assertTransition(TIMESHEET_TRANSITIONS, timesheet.status, 'submitted', AppError);

  const actorId = access.userIdOf(user);
  const previous = timesheet.status;
  const fieldDiff = previousSnapshot
    ? buildFieldDiff(previousSnapshot, {
        clockIn: timesheet.clockIn,
        clockOut: timesheet.clockOut,
        breaks: timesheet.breaks,
        totalHours: timesheet.totalHours,
        totalPay: timesheet.totalPay,
      })
    : undefined;

  clearAcknowledgementIfStale(timesheet);

  timesheet.status = 'submitted';
  timesheet.updatedBy = actorId;
  if (previous === 'returned') {
    timesheet.resubmissionCount = (timesheet.resubmissionCount || 0) + 1;
    timesheet.previousSubmissionAt = timesheet.returnedAt || timesheet.updatedAt || new Date();
  }
  appendStatusHistory(timesheet, {
    from: previous,
    to: 'submitted',
    by: actorId,
    reason: previous === 'returned' ? 'Resubmitted after return' : 'Submitted',
    fieldDiff,
  });

  await timesheet.save();
  await AuditService.logTimesheetAction({
    entityId: timesheet._id,
    action: 'submitted',
    createdBy: actorId,
    subjectUserId: timesheet.workerId,
    description: `Timesheet ${timesheet._id} submitted`,
    changes: { status: { from: previous, to: 'submitted' }, fieldDiff },
    failClosed: true,
    req,
  });

  void CareRecordNotificationService.onTimesheetSubmitted(timesheet, actorId);
  return { timesheet };
}

async function softDeleteTimesheet(user, timesheetId) {
  const timesheet = await Timesheet.findById(timesheetId);
  if (!timesheet) {
    throw new AppError('Timesheet not found', 404, undefined, true, 'NOT_FOUND');
  }

  const isAdmin = access.isAdmin(user);
  const isOwner = access.canWorkerOwnTimesheet(user, timesheet);
  if (!isAdmin && !isOwner) {
    throw new AppError('Not authorized to delete this timesheet', 403, undefined, true, 'NOT_AUTHORIZED');
  }

  if (timesheet.status === 'approved' && !isAdmin) {
    throw new AppError('Cannot delete approved timesheet', 400, undefined, true, 'VALIDATION_FAILED');
  }

  const actorId = access.userIdOf(user);

  if (timesheet.status === 'draft') {
    const updated = await withTransaction(async (session) => {
      timesheet.discardedAt = new Date();
      timesheet.discardedBy = actorId;
      timesheet.updatedBy = actorId;
      await timesheet.save({ session });
      await AuditService.logTimesheetAction({
        entityId: timesheet._id,
        action: 'deleted',
        createdBy: actorId,
        subjectUserId: timesheet.workerId,
        description: `Timesheet ${timesheet._id} draft discarded`,
        session,
        failClosed: true,
      });
      return timesheet;
    });
    return { timesheet: updated, mode: 'discarded' };
  }

  const updated = await withTransaction(async (session) => {
    timesheet.archivedAt = new Date();
    timesheet.archivedBy = actorId;
    timesheet.archiveReason = 'Soft-archived (compliance retention)';
    timesheet.updatedBy = actorId;
    await timesheet.save({ session });
    await AuditService.logTimesheetAction({
      entityId: timesheet._id,
      action: 'archived',
      createdBy: actorId,
      subjectUserId: timesheet.workerId,
      description: `Timesheet ${timesheet._id} archived`,
      session,
      failClosed: true,
    });
    return timesheet;
  });
  return { timesheet: updated, mode: 'archived' };
}

async function buildEvidencePack(user, { clientId, startDate, endDate } = {}) {
  let filterClientId = clientId;

  if (access.isClient(user)) {
    filterClientId = access.userIdOf(user);
  } else if (access.isAdmin(user)) {
    if (!filterClientId) {
      throw new AppError('clientId is required', 400, undefined, true, 'VALIDATION_FAILED');
    }
  } else if (access.isWorker(user)) {
    if (!filterClientId) {
      throw new AppError('clientId is required', 400, undefined, true, 'VALIDATION_FAILED');
    }
  } else {
    throw new AppError('Not authorized', 403, undefined, true, 'NOT_AUTHORIZED');
  }

  const query = {
    clientId: filterClientId,
    status: { $in: [...access.CLIENT_VISIBLE_TIMESHEET_STATUSES, 'draft'] },
  };

  if (access.isWorker(user)) {
    query.workerId = access.userIdOf(user);
  }
  if (access.isClient(user)) {
    query.status = { $in: [...access.CLIENT_VISIBLE_TIMESHEET_STATUSES] };
  }

  if (startDate || endDate) {
    query.clockIn = {};
    if (startDate) query.clockIn.$gte = new Date(startDate);
    if (endDate) query.clockIn.$lte = new Date(endDate);
  }

  const timesheets = await Timesheet.find(query)
    .populate('workerId', 'firstName lastName email')
    .sort({ clockIn: -1 })
    .limit(500)
    .lean();

  const ids = timesheets.map((t) => t._id);
  const notes = ids.length
    ? await ProgressNote.find({
        timesheetId: { $in: ids },
        status: { $in: [...access.CLIENT_VISIBLE_NOTE_STATUSES, 'draft'] },
        ...(access.isClient(user)
          ? {
              status: { $in: [...access.CLIENT_VISIBLE_NOTE_STATUSES] },
              confidentialityLevel: { $in: [...access.CLIENT_VISIBLE_CONFIDENTIALITY] },
            }
          : {}),
      })
        .sort({ createdAt: -1 })
        .lean()
    : [];

  const actorId = access.userIdOf(user);
  await AuditService.logTimesheetAction({
    entityId: ids[0] || filterClientId,
    action: 'exported',
    createdBy: actorId,
    description: `Evidence pack exported for client ${filterClientId} (${timesheets.length} sessions)`,
    changes: {
      clientId: String(filterClientId),
      timesheetCount: timesheets.length,
      noteCount: notes.length,
      startDate: startDate || null,
      endDate: endDate || null,
    },
    failClosed: true,
  });

  const billingReady = [];
  const excluded = [];
  for (const ts of timesheets) {
    const linked = notes.filter((n) => String(n.timesheetId) === String(ts._id));
    const compliance = computeComplianceState(ts, linked);
    const fingerprintOk =
      !ts.participantAcknowledgement?.signedAt ||
      !ts.acknowledgementFingerprint ||
      ts.acknowledgementFingerprint === computeHoursFingerprint(ts);
    const exportable =
      ts.status === 'approved' &&
      compliance.hasAck &&
      compliance.hasLockedNote &&
      fingerprintOk;
    if (exportable) billingReady.push(ts);
    else {
      excluded.push({
        id: ts._id,
        status: ts.status,
        blockers: compliance.blockers,
        reason: !fingerprintOk ? 'ACK_STALE' : 'NOT_BILLING_READY',
      });
    }
  }

  return {
    exportedAt: new Date().toISOString(),
    retentionHint: 'Retain care records for at least 7 years from creation (AU/NDIS working rule).',
    clientId: filterClientId,
    timesheets,
    progressNotes: notes,
    /** Payroll/billing-safe subset: approved + ack + locked note + valid fingerprint */
    billingExport: {
      timesheets: billingReady,
      progressNotes: notes.filter((n) =>
        billingReady.some((t) => String(t._id) === String(n.timesheetId)),
      ),
      included: billingReady.length,
      excludedCount: excluded.length,
      excluded,
    },
  };
}

module.exports = {
  bindSubjectFields,
  listWorkerSupportClients,
  getApprovalEligibility,
  approveTimesheet,
  bulkApproveTimesheets,
  returnTimesheet,
  rejectTimesheet,
  acknowledgeTimesheet,
  clearAcknowledgementIfStale,
  submitTimesheetForReview,
  softDeleteTimesheet,
  buildEvidencePack,
  computeHoursFingerprint,
  computeComplianceState,
  toListFlags,
};
