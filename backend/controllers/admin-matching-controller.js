const asyncHandler = require('express-async-handler');
const AppError = require('../utils/appError');
const { sendAdminSuccess } = require('../utils/adminResponse');
const marketplaceOps = require('../services/marketplaceOpsService');
const { attachComplianceSnapshot } = require('../services/complianceSnapshotService');
const Job = require('../models/job-model');

exports.listAssignments = asyncHandler(async (req, res) => {
  const data = await marketplaceOps.listAssignments({
    status: req.query.status,
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendAdminSuccess(res, data);
});

exports.getAssignment = asyncHandler(async (req, res) => {
  const job = await marketplaceOps.getAssignmentDetail(req.params.jobId);
  if (!job) throw new AppError('Assignment / job not found', 404);
  return sendAdminSuccess(res, { job });
});

exports.listUnmatchedClients = asyncHandler(async (req, res) => {
  const data = await marketplaceOps.listUnmatchedClients({
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendAdminSuccess(res, data);
});

exports.getUtilization = asyncHandler(async (req, res) => {
  const data = await marketplaceOps.getUtilizationSummary();
  return sendAdminSuccess(res, data);
});

exports.listAvailability = asyncHandler(async (req, res) => {
  const data = await marketplaceOps.listWorkerAvailability({
    day: req.query.day,
    search: req.query.search,
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendAdminSuccess(res, data);
});

exports.refreshComplianceSnapshot = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.jobId);
  if (!job) throw new AppError('Job not found', 404);
  if (!job.selectedWorker && !req.body?.workerUserId) {
    throw new AppError('selectedWorker or workerUserId required for snapshot', 400);
  }
  if (req.body?.workerUserId) {
    job.selectedWorker = req.body.workerUserId;
  }
  const snapshot = await attachComplianceSnapshot(job, {
    workerUserId: job.selectedWorker,
    triggeredBy: 'admin',
    requireNdisScreening: req.body?.requireNdisScreening === true,
    serviceType: req.body?.serviceType,
    jurisdiction: req.body?.jurisdiction,
  });
  await job.save();
  return sendAdminSuccess(res, { jobId: job._id, complianceSnapshot: snapshot }, {
    message: 'Compliance snapshot captured',
  });
});
