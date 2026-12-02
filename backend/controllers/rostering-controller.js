const asyncHandler = require('express-async-handler');
const { sendAdminSuccess } = require('../utils/adminResponse');
const AppError = require('../utils/appError');
const rosterService = require('../services/rostering/rosterService');
const attendanceService = require('../services/rostering/attendanceService');
const {
  expireOffers,
  complianceRecheck,
  sendShiftReminders,
  generateAllRecurring,
} = require('../services/rostering/rosterCronJobs');
const {
  SupportRequirement,
  ServiceRelationship,
  DoNotMatch,
  LeaveException,
  RecurringShiftTemplate,
  RosterChangeRequest,
} = require('../models/Rostering');
const { REASON_CODES } = require('../constants/rostering');
const { recordRosterEvent } = require('../services/rostering/rosterEventService');

const requestIdOf = (req) => req.requestId || req.headers['x-request-id'] || null;

exports.createShift = asyncHandler(async (req, res) => {
  const data = await rosterService.createShift({
    adminId: req.user._id,
    payload: req.body,
    requestId: requestIdOf(req),
  });
  return sendAdminSuccess(res, data, { statusCode: 201, message: 'Shift created' });
});

exports.listShifts = asyncHandler(async (req, res) => {
  const data = await rosterService.listShifts(req.query);
  return sendAdminSuccess(res, data.items, { meta: data.meta });
});

exports.getShift = asyncHandler(async (req, res) => {
  const data = await rosterService.getShift(req.params.id);
  return sendAdminSuccess(res, data);
});

exports.patchShift = asyncHandler(async (req, res) => {
  const data = await rosterService.patchShift({
    adminId: req.user._id,
    shiftId: req.params.id,
    patch: req.body,
    expectedVersion: req.body.version,
    requestId: requestIdOf(req),
  });
  return sendAdminSuccess(res, data, { message: 'Shift updated' });
});

exports.matchShift = asyncHandler(async (req, res) => {
  const detail = await rosterService.getShift(req.params.id);
  const results = await rosterService.matchShift(detail.shift, {
    workerIds: req.body.workerIds,
    limit: req.body.limit,
  });
  return sendAdminSuccess(res, results);
});

exports.createOffers = asyncHandler(async (req, res) => {
  const data = await rosterService.createOffers({
    adminId: req.user._id,
    shiftId: req.params.id,
    workerIds: req.body.workerIds,
    requestId: requestIdOf(req),
  });
  return sendAdminSuccess(res, data, { statusCode: 201, message: 'Offers sent' });
});

exports.listApprovals = asyncHandler(async (req, res) => {
  const data = await rosterService.listApprovals();
  return sendAdminSuccess(res, data);
});

exports.approveAssignment = asyncHandler(async (req, res) => {
  const data = await rosterService.approveAssignment({
    adminId: req.user._id,
    assignmentId: req.params.id,
    expectedVersion: req.body.version,
    idempotencyKey: req.body.idempotencyKey || req.headers['idempotency-key'],
    requestId: requestIdOf(req),
  });
  return sendAdminSuccess(res, data, { message: 'Assignment approved' });
});

exports.rejectAssignment = asyncHandler(async (req, res) => {
  const data = await rosterService.rejectAssignment({
    adminId: req.user._id,
    assignmentId: req.params.id,
    reasonCode: req.body.reasonCode,
    reasonText: req.body.reasonText,
    idempotencyKey: req.body.idempotencyKey || req.headers['idempotency-key'],
    requestId: requestIdOf(req),
  });
  return sendAdminSuccess(res, data, { message: 'Assignment rejected' });
});

exports.cancelShift = asyncHandler(async (req, res) => {
  const data = await rosterService.cancelShift({
    adminId: req.user._id,
    shiftId: req.params.id,
    reasonCode: req.body.reasonCode,
    reasonText: req.body.reasonText,
    billableCancel: req.body.billableCancel,
    expectedVersion: req.body.version,
    requestId: requestIdOf(req),
  });
  return sendAdminSuccess(res, data, { message: 'Shift cancelled' });
});

exports.markNoShow = asyncHandler(async (req, res) => {
  const data = await rosterService.markNoShow({
    adminId: req.user._id,
    shiftId: req.params.id,
    reasonCode: req.body.reasonCode,
    reasonText: req.body.reasonText,
    requestId: requestIdOf(req),
  });
  return sendAdminSuccess(res, data, { message: 'Marked no-show' });
});

exports.riskDashboard = asyncHandler(async (req, res) => {
  const data = await rosterService.getRiskDashboard();
  return sendAdminSuccess(res, data);
});

exports.exportEvents = asyncHandler(async (req, res) => {
  const csv = await rosterService.exportEventsCsv(req.query);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="roster-events.csv"');
  return res.status(200).send(csv);
});

exports.listReasonCodes = asyncHandler(async (req, res) => {
  return sendAdminSuccess(res, Object.values(REASON_CODES));
});

exports.upsertSupportRequirement = asyncHandler(async (req, res) => {
  const participantId = req.params.participantId || req.body.participantId;
  if (!participantId) throw new AppError('participantId required', 400);
  const doc = await SupportRequirement.findOneAndUpdate(
    { participantId, active: true },
    { ...req.body, participantId, createdByAdminId: req.user._id, active: true },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return sendAdminSuccess(res, doc, { message: 'Support requirement saved' });
});

exports.listSupportRequirements = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.participantId) filter.participantId = req.query.participantId;
  const rows = await SupportRequirement.find(filter).sort({ updatedAt: -1 }).lean();
  return sendAdminSuccess(res, rows);
});

exports.createRelationship = asyncHandler(async (req, res) => {
  const doc = await ServiceRelationship.create({
    ...req.body,
    createdByAdminId: req.user._id,
  });
  await recordRosterEvent({
    actorId: req.user._id,
    actorRole: 'admin',
    entityType: 'ServiceRelationship',
    entityId: doc._id,
    action: 'RELATIONSHIP_CREATED',
    afterStatus: doc.status,
    requestId: requestIdOf(req),
  });
  return sendAdminSuccess(res, doc, { statusCode: 201 });
});

exports.listRelationships = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.participantId) filter.participantId = req.query.participantId;
  if (req.query.workerId) filter.workerId = req.query.workerId;
  const rows = await ServiceRelationship.find(filter).sort({ updatedAt: -1 }).lean();
  return sendAdminSuccess(res, rows);
});

exports.createDoNotMatch = asyncHandler(async (req, res) => {
  if (!req.body.reasonCode) throw new AppError('reasonCode required', 400);
  const doc = await DoNotMatch.create({
    ...req.body,
    createdByAdminId: req.user._id,
    active: true,
  });
  return sendAdminSuccess(res, doc, { statusCode: 201 });
});

exports.listDoNotMatch = asyncHandler(async (req, res) => {
  const rows = await DoNotMatch.find({ active: true }).lean();
  return sendAdminSuccess(res, rows);
});

exports.createRecurringTemplate = asyncHandler(async (req, res) => {
  const doc = await RecurringShiftTemplate.create({
    ...req.body,
    createdByAdminId: req.user._id,
  });
  return sendAdminSuccess(res, doc, { statusCode: 201 });
});

exports.generateRecurring = asyncHandler(async (req, res) => {
  const data = await rosterService.generateRecurringOccurrences({
    templateId: req.params.id,
    weeks: req.body.weeks || 6,
    adminId: req.user._id,
    requestId: requestIdOf(req),
  });
  return sendAdminSuccess(res, data, { message: 'Occurrences generated' });
});

exports.resolveChangeRequest = asyncHandler(async (req, res) => {
  const doc = await RosterChangeRequest.findById(req.params.id);
  if (!doc) throw new AppError('Change request not found', 404);
  doc.status = req.body.status;
  doc.resolvedByAdminId = req.user._id;
  doc.resolvedAt = new Date();
  await doc.save();
  return sendAdminSuccess(res, doc);
});

// Worker
exports.workerListOffers = asyncHandler(async (req, res) => {
  const data = await rosterService.listWorkerOffers(req.user._id);
  res.status(200).json({ status: 'success', data });
});

exports.workerRespondOffer = asyncHandler(async (req, res) => {
  const data = await rosterService.respondToOffer({
    workerId: req.user._id,
    offerId: req.params.id,
    accept: Boolean(req.body.accept),
    reasonCode: req.body.reasonCode,
    reasonText: req.body.reasonText,
    idempotencyKey: req.body.idempotencyKey || req.headers['idempotency-key'],
    requestId: requestIdOf(req),
  });
  res.status(200).json({ status: 'success', data });
});

exports.workerRoster = asyncHandler(async (req, res) => {
  const data = await rosterService.listWorkerRoster(req.user._id, req.query);
  res.status(200).json({ status: 'success', data });
});

exports.workerCheckIn = asyncHandler(async (req, res) => {
  const data = await attendanceService.checkIn({
    workerId: req.user._id,
    shiftId: req.params.id,
    requestId: requestIdOf(req),
  });
  res.status(200).json({ status: 'success', data });
});

exports.workerCheckOut = asyncHandler(async (req, res) => {
  const data = await attendanceService.checkOut({
    workerId: req.user._id,
    shiftId: req.params.id,
    requestId: requestIdOf(req),
  });
  res.status(200).json({ status: 'success', data });
});

exports.workerLeaveCreate = asyncHandler(async (req, res) => {
  const doc = await LeaveException.create({
    ...req.body,
    workerId: req.user._id,
    createdByRole: 'worker',
    createdById: req.user._id,
  });
  res.status(201).json({ status: 'success', data: doc });
});

exports.workerLeaveList = asyncHandler(async (req, res) => {
  const rows = await LeaveException.find({ workerId: req.user._id }).sort({ startAt: -1 }).lean();
  res.status(200).json({ status: 'success', data: rows });
});

exports.workerChangeRequest = asyncHandler(async (req, res) => {
  if (!req.body.reasonCode) throw new AppError('reasonCode required', 400);
  const doc = await RosterChangeRequest.create({
    ...req.body,
    requestedById: req.user._id,
    requestedByRole: 'worker',
  });
  res.status(201).json({ status: 'success', data: doc });
});

// Client
exports.clientRoster = asyncHandler(async (req, res) => {
  const data = await rosterService.listClientRoster(req.user._id, req.query);
  res.status(200).json({ status: 'success', data });
});

exports.clientChangeRequest = asyncHandler(async (req, res) => {
  if (!req.body.reasonCode) throw new AppError('reasonCode required', 400);
  const doc = await RosterChangeRequest.create({
    ...req.body,
    requestedById: req.user._id,
    requestedByRole: 'client',
  });
  res.status(201).json({ status: 'success', data: doc });
});

// Cron (Bearer CRON_SECRET)
const assertCronSecret = (req) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!process.env.CRON_SECRET || token !== process.env.CRON_SECRET) {
    throw new AppError('Unauthorized cron request', 401);
  }
};

exports.cronExpireOffers = asyncHandler(async (req, res) => {
  assertCronSecret(req);
  const data = await expireOffers();
  res.status(200).json({ status: 'success', data });
});

exports.cronComplianceRecheck = asyncHandler(async (req, res) => {
  assertCronSecret(req);
  const data = await complianceRecheck();
  res.status(200).json({ status: 'success', data });
});

exports.cronReminders = asyncHandler(async (req, res) => {
  assertCronSecret(req);
  const data = await sendShiftReminders();
  res.status(200).json({ status: 'success', data });
});

exports.cronGenerateRecurring = asyncHandler(async (req, res) => {
  assertCronSecret(req);
  const data = await generateAllRecurring();
  res.status(200).json({ status: 'success', data });
});
