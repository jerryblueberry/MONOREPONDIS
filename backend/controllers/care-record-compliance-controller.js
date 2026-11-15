const asyncHandler = require('express-async-handler');
const Timesheet = require('../models/TimeSheet/time-sheet-model');
const ProgressNote = require('../models/ProgressNote/progress-note-model');
const access = require('../utils/careRecordAccess');
const { getActivePolicy, updatePolicy } = require('../services/careRecordPolicyService');
const { listIncidentQueue } = require('../services/incidentEscalationService');
const { listVersions } = require('../services/progressNoteVersionService');
const TimesheetCompliance = require('../services/timesheetComplianceService');
const AppError = require('../utils/appError');

exports.getComplianceDashboard = asyncHandler(async (req, res) => {
  if (!access.isAdmin(req.user)) {
    throw new AppError('Only admins can view compliance dashboard', 403, undefined, true, 'NOT_AUTHORIZED');
  }

  const now = new Date();
  const returnedCutoff = new Date(now.getTime() - 48 * 3600_000);

  const [missingAck, returnedStale, lateNotes, incidentQueue, policy] = await Promise.all([
    Timesheet.countDocuments({
      status: { $in: ['submitted', 'pending_review'] },
      'participantAcknowledgement.signedAt': { $exists: false },
    }),
    Timesheet.countDocuments({
      status: 'returned',
      returnedAt: { $lte: returnedCutoff },
    }),
    ProgressNote.countDocuments({
      isLateEntry: true,
      status: { $in: ['submitted', 'reviewed', 'approved'] },
    }),
    listIncidentQueue({ limit: 25 }),
    getActivePolicy(),
  ]);

  // Sample submitted timesheets missing locked notes (capped) — one batch notes query (no N+1)
  const submitted = await Timesheet.find({ status: { $in: ['submitted', 'pending_review'] } })
    .select('workerId clientName clockOut status participantAcknowledgement')
    .sort({ clockOut: -1 })
    .limit(40)
    .lean();

  const submittedIds = submitted.map((row) => row._id);
  const notesForSample = submittedIds.length
    ? await ProgressNote.find({ timesheetId: { $in: submittedIds } })
      .select('timesheetId status submittedAt lockedAt isLateEntry createdAt')
      .lean()
    : [];
  const notesByTimesheet = new Map();
  for (const note of notesForSample) {
    const key = String(note.timesheetId);
    if (!notesByTimesheet.has(key)) notesByTimesheet.set(key, []);
    notesByTimesheet.get(key).push(note);
  }

  const withCompliance = [];
  for (const row of submitted) {
    const notes = notesByTimesheet.get(String(row._id)) || [];
    const compliance = TimesheetCompliance.toListFlags(
      TimesheetCompliance.computeComplianceState(row, notes, {
        lateHours: policy.lateThresholdHours,
        overdueHours: policy.overdueThresholdHours,
        noteRequired: policy.noteRequiredForApprove,
      }),
    );
    if (!compliance.canApprove) {
      withCompliance.push({ ...row, compliance });
    }
  }

  res.json({
    success: true,
    data: {
      policyVersion: policy.version,
      counts: {
        missingAck,
        returnedStale,
        lateNotes,
        blockedApprovals: withCompliance.length,
        incidentQueue: incidentQueue.length,
      },
      blockedSample: withCompliance.slice(0, 20),
      incidents: incidentQueue,
    },
  });
});

exports.getPolicy = asyncHandler(async (req, res) => {
  if (!access.isAdmin(req.user)) {
    throw new AppError('Only admins can view policy', 403, undefined, true, 'NOT_AUTHORIZED');
  }
  const policy = await getActivePolicy();
  res.json({ success: true, data: { policy } });
});

exports.putPolicy = asyncHandler(async (req, res) => {
  const policy = await updatePolicy(req.user, req.body || {});
  res.json({ success: true, message: 'Policy updated', data: { policy } });
});

exports.getNoteVersions = asyncHandler(async (req, res) => {
  if (!access.isAdmin(req.user) && !access.isWorker(req.user)) {
    throw new AppError('Not authorized', 403, undefined, true, 'NOT_AUTHORIZED');
  }
  const versions = await listVersions(req.params.id, {
    limit: parseInt(req.query.limit, 10) || 50,
  });
  res.json({ success: true, data: { versions } });
});
