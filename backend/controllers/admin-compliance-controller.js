const asyncHandler = require('express-async-handler');
const mongoose = require('mongoose');
const WorkerProfile = require('../models/worker-profile-model');
const ClientProfile = require('../models/client-profile-model');
const ProgressNote = require('../models/ProgressNote/progress-note-model');
const TimeSheet = require('../models/TimeSheet/time-sheet-model');
const WorkerReference = require('../models/worker-reference-model');
const CertificateStatusService = require('../services/certificateStatusService');
const careRecordPolicyService = require('../services/careRecordPolicyService');
const { evaluateWorkerEligibility } = require('../services/workerComplianceEvaluationService');
const AppError = require('../utils/appError');
const { sendAdminSuccess } = require('../utils/adminResponse');
const {
  getAdminOpsCache,
  setAdminOpsCache,
  ADMIN_OPS_CACHE_TTL_MS,
} = require('../utils/adminOpsCache');

function certStatusOrFilter(status) {
  return {
    $or: [
      { 'certifications.verificationStatus': status },
      { 'otherCertifications.verificationStatus': status },
    ],
  };
}

/**
 * GET /admin/compliance/workers/summary
 */
exports.getWorkerComplianceSummary = asyncHandler(async (req, res) => {
  const [
    totalWorkers,
    fullyVerified,
    incompleteOnboarding,
    pendingCertWorkers,
    expiredCertWorkers,
    expiringSoonWorkers,
  ] = await Promise.all([
    WorkerProfile.countDocuments({}),
    WorkerProfile.countDocuments({ 'verificationStatus.overall': 'Fully Verified' }),
    WorkerProfile.countDocuments({
      $or: [
        { onboardingComplete: { $ne: true } },
        { 'profileCompleteness.percentage': { $lt: 80 } },
      ],
    }),
    WorkerProfile.countDocuments(certStatusOrFilter('Pending')),
    WorkerProfile.countDocuments(certStatusOrFilter('Expired')),
    WorkerProfile.countDocuments(certStatusOrFilter('Expiring Soon')),
  ]);

  return sendAdminSuccess(res, {
    totalWorkers,
    fullyVerified,
    incompleteOnboarding,
    pendingDocuments: pendingCertWorkers,
    expiredCredentials: expiredCertWorkers,
    expiringWithin30Days: expiringSoonWorkers,
    policyVersion: 'platform',
  });
});

/**
 * GET /admin/compliance/documents?status=Pending|Expiring Soon|Expired
 * Row-limited via $unwind (not profile-limited).
 */
exports.listComplianceDocuments = asyncHandler(async (req, res) => {
  const status = req.query.status || 'Pending';
  const allowed = ['Pending', 'Expiring Soon', 'Expired', 'Verified', 'Rejected'];
  if (!allowed.includes(status)) {
    throw new AppError(`status must be one of ${allowed.join(', ')}`, 400);
  }

  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const page = Math.max(1, Number(req.query.page) || 1);
  const skip = (page - 1) * limit;

  const [facet] = await WorkerProfile.aggregate([
    { $match: certStatusOrFilter(status) },
    {
      $project: {
        firstName: 1,
        lastName: 1,
        user: 1,
        rows: {
          $concatArrays: [
            {
              $map: {
                input: {
                  $filter: {
                    input: { $ifNull: ['$certifications', []] },
                    as: 'c',
                    cond: { $eq: ['$$c.verificationStatus', status] },
                  },
                },
                as: 'c',
                in: {
                  kind: 'typed',
                  certificationId: '$$c._id',
                  certTypeId: '$$c.certificationType',
                  title: null,
                  verificationStatus: '$$c.verificationStatus',
                  expiryDate: '$$c.expiryDate',
                  issuedDate: '$$c.issuedDate',
                },
              },
            },
            {
              $map: {
                input: {
                  $filter: {
                    input: { $ifNull: ['$otherCertifications', []] },
                    as: 'c',
                    cond: { $eq: ['$$c.verificationStatus', status] },
                  },
                },
                as: 'c',
                in: {
                  kind: 'other',
                  certificationId: '$$c._id',
                  certTypeId: null,
                  title: { $ifNull: ['$$c.certificationTitle', 'Other certification'] },
                  verificationStatus: '$$c.verificationStatus',
                  expiryDate: '$$c.expiryDate',
                  issuedDate: '$$c.issuedDate',
                },
              },
            },
          ],
        },
      },
    },
    { $unwind: '$rows' },
    {
      $facet: {
        total: [{ $count: 'count' }],
        items: [
          { $skip: skip },
          { $limit: limit },
          {
            $lookup: {
              from: 'users',
              localField: 'user',
              foreignField: '_id',
              as: 'userDoc',
            },
          },
          {
            $lookup: {
              from: 'certificationtypes',
              localField: 'rows.certTypeId',
              foreignField: '_id',
              as: 'certTypeDoc',
            },
          },
          {
            $project: {
              kind: '$rows.kind',
              workerProfileId: '$_id',
              userId: { $arrayElemAt: ['$userDoc._id', 0] },
              workerEmail: { $arrayElemAt: ['$userDoc.email', 0] },
              workerFirst: {
                $ifNull: ['$firstName', { $arrayElemAt: ['$userDoc.firstName', 0] }],
              },
              workerLast: {
                $ifNull: ['$lastName', { $arrayElemAt: ['$userDoc.lastName', 0] }],
              },
              certificationId: '$rows.certificationId',
              titleTyped: { $arrayElemAt: ['$certTypeDoc.name', 0] },
              category: { $arrayElemAt: ['$certTypeDoc.category', 0] },
              titleOther: '$rows.title',
              kindRow: '$rows.kind',
              verificationStatus: '$rows.verificationStatus',
              expiryDate: '$rows.expiryDate',
              issuedDate: '$rows.issuedDate',
            },
          },
        ],
      },
    },
  ]);

  const total = facet?.total?.[0]?.count || 0;
  const documents = (facet?.items || []).map((row) => {
    const workerName =
      [row.workerFirst, row.workerLast].filter(Boolean).join(' ') || 'Worker';
    const title =
      row.kindRow === 'typed'
        ? row.titleTyped || 'Certification'
        : row.titleOther || 'Other certification';
    return {
      kind: row.kindRow,
      workerProfileId: String(row.workerProfileId),
      userId: row.userId ? String(row.userId) : undefined,
      workerName,
      workerEmail: row.workerEmail,
      certificationId: row.certificationId ? String(row.certificationId) : undefined,
      title,
      category: row.category,
      verificationStatus: row.verificationStatus,
      expiryDate: row.expiryDate,
      issuedDate: row.issuedDate,
      deepLink: `/worker-details/${row.workerProfileId}`,
    };
  });

  return sendAdminSuccess(
    res,
    { documents, status },
    {
      meta: {
        results: documents.length,
        total,
        page,
        limit,
        totalPages: total > 0 ? Math.ceil(total / limit) : 0,
      },
    },
  );
});

/**
 * GET /admin/compliance/expiring?days=30
 */
exports.listExpiringCredentials = asyncHandler(async (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 180);
  const expiring = await CertificateStatusService.getExpiringCertificates(days);
  return sendAdminSuccess(res, { days, certificates: expiring });
});

/**
 * GET /admin/compliance/workers/:workerProfileId/eligibility
 */
exports.getWorkerEligibility = asyncHandler(async (req, res) => {
  const { cacheEligibilitySummary } = require('../services/workerComplianceEvaluationService');
  if (!mongoose.Types.ObjectId.isValid(req.params.workerProfileId)) {
    throw new AppError('Invalid worker profile id', 400);
  }
  const result = await evaluateWorkerEligibility({
    workerProfileId: req.params.workerProfileId,
    requireNdisScreening: req.query.requireNdisScreening === 'true',
    requireScreeningOrPolice: req.query.requireScreeningOrPolice === 'true',
    serviceType: req.query.serviceType,
    jurisdiction: req.query.jurisdiction,
  });
  cacheEligibilitySummary(req.params.workerProfileId, result).catch(() => {});
  return sendAdminSuccess(res, result);
});

/**
 * GET /admin/queues — aggregated operational queues (45s TTL)
 */
exports.getOperationalQueues = asyncHandler(async (req, res) => {
  const cacheKey = 'queues:v1';
  const cached = getAdminOpsCache(cacheKey);
  if (cached) {
    return sendAdminSuccess(res, { ...cached, cache: { hit: true, ttlMs: ADMIN_OPS_CACHE_TTL_MS } });
  }

  const Job = require('../models/job-model');
  const Incident = require('../models/Platform/incident-model');
  const [
    submittedClients,
    pendingCertWorkers,
    expiringSoonWorkers,
    expiredCertWorkers,
    incompleteOnboarding,
    noteReviews,
    openCorrections,
    pendingTimesheets,
    pendingReferences,
    openJobs,
    openIncidents,
  ] = await Promise.all([
    ClientProfile.countDocuments({ status: 'submitted', isDeleted: { $ne: true } }),
    WorkerProfile.countDocuments(certStatusOrFilter('Pending')),
    WorkerProfile.countDocuments(certStatusOrFilter('Expiring Soon')),
    WorkerProfile.countDocuments(certStatusOrFilter('Expired')),
    WorkerProfile.countDocuments({
      $or: [
        { onboardingComplete: { $ne: true } },
        { 'profileCompleteness.percentage': { $lt: 80 } },
      ],
    }),
    ProgressNote.countDocuments({ status: 'submitted' }),
    ProgressNote.countDocuments({ 'correctionRequests.status': 'open' }),
    TimeSheet.countDocuments({ status: { $in: ['submitted', 'pending_review'] } }),
    WorkerReference.countDocuments({ status: 'Pending' }),
    Job.countDocuments({ status: { $in: ['open', 'in-progress'] } }),
    Incident.countDocuments({ status: { $in: ['open', 'investigating'] } }),
  ]);

  let careCompliance = null;
  try {
    await careRecordPolicyService.getActivePolicy();
    careCompliance = { available: true, deepLink: '/admin/care-record-compliance' };
  } catch {
    careCompliance = { available: false };
  }

  const queues = [
    {
      key: 'client_onboarding',
      label: 'Client onboarding',
      count: submittedClients,
      deepLink: '/admin/clients?status=submitted',
      priority: submittedClients > 0 ? 'HIGH' : 'NORMAL',
    },
    {
      key: 'worker_documents',
      label: 'Document verification',
      count: pendingCertWorkers,
      deepLink: '/admin/compliance/documents?status=Pending',
      priority: pendingCertWorkers > 0 ? 'HIGH' : 'NORMAL',
    },
    {
      key: 'expiring_credentials',
      label: 'Expiring credentials',
      count: expiringSoonWorkers,
      deepLink: '/admin/compliance/documents?status=Expiring%20Soon',
      priority: expiringSoonWorkers > 0 ? 'URGENT' : 'NORMAL',
    },
    {
      key: 'compliance_failures',
      label: 'Expired credentials',
      count: expiredCertWorkers,
      deepLink: '/admin/compliance/documents?status=Expired',
      priority: expiredCertWorkers > 0 ? 'URGENT' : 'NORMAL',
    },
    {
      key: 'worker_onboarding',
      label: 'Worker onboarding incomplete',
      count: incompleteOnboarding,
      deepLink: '/admin/workers',
      priority: 'NORMAL',
    },
    {
      key: 'note_reviews',
      label: 'Progress note reviews',
      count: noteReviews,
      deepLink: '/time-sheets?view=progress-notes',
      priority: noteReviews > 0 ? 'HIGH' : 'NORMAL',
    },
    {
      key: 'correction_requests',
      label: 'Correction requests',
      count: openCorrections,
      deepLink: '/admin/queues?focus=corrections',
      priority: openCorrections > 0 ? 'HIGH' : 'NORMAL',
    },
    {
      key: 'timesheet_reviews',
      label: 'Timesheet reviews',
      count: pendingTimesheets,
      deepLink: '/time-sheets',
      priority: pendingTimesheets > 0 ? 'HIGH' : 'NORMAL',
    },
    {
      key: 'references',
      label: 'Pending references',
      count: typeof pendingReferences === 'number' ? pendingReferences : 0,
      deepLink: '/admin/all-references',
      priority: 'NORMAL',
    },
    {
      key: 'care_compliance',
      label: 'Care record compliance',
      count: careCompliance?.available ? 1 : 0,
      deepLink: '/admin/care-record-compliance',
      priority: 'NORMAL',
      meta: careCompliance,
    },
    {
      key: 'open_jobs',
      label: 'Open job pipeline',
      count: openJobs,
      deepLink: '/admin/matching',
      priority: openJobs > 10 ? 'HIGH' : 'NORMAL',
    },
    {
      key: 'open_incidents',
      label: 'Open incidents',
      count: openIncidents,
      deepLink: '/admin/incidents',
      priority: openIncidents > 0 ? 'HIGH' : 'NORMAL',
    },
    {
      key: 'marketplace_insights',
      label: 'Marketplace insights',
      count: 1,
      deepLink: '/admin/insights',
      priority: 'NORMAL',
    },
  ];

  const payload = {
    generatedAt: new Date(),
    queues,
  };
  setAdminOpsCache(cacheKey, payload);
  return sendAdminSuccess(res, {
    ...payload,
    cache: { hit: false, ttlMs: ADMIN_OPS_CACHE_TTL_MS },
  });
});
