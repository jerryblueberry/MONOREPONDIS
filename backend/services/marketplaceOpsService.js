/**
 * Phase 3 marketplace aggregations — assignments, unmatched clients, utilization, availability.
 * Uses Job embeds (no separate Assignment collection).
 */

const Job = require('../models/job-model');
const ClientProfile = require('../models/client-profile-model');
const WorkerProfile = require('../models/worker-profile-model');
const { evaluateAndCacheClientReadiness } = require('./clientReadinessService');

async function listAssignments({ status, page = 1, limit = 25 } = {}) {
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const skip = (pageNum - 1) * limitNum;

  const query = {};
  if (status) {
    query.status = status;
  } else {
    query.status = { $in: ['open', 'in-progress', 'filled'] };
  }

  const [total, jobs] = await Promise.all([
    Job.countDocuments(query),
    Job.find(query)
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate('employer', 'firstName lastName email')
      .populate('selectedWorker', 'firstName lastName email')
      .populate('clientProfile', 'organizationName accountType status ndisNumber')
      .select(
        'title status location applicants selectedWorker employer clientProfile complianceSnapshot createdAt updatedAt expiresAt',
      )
      .lean(),
  ]);

  const rows = jobs.map((job) => {
    const applicants = job.applicants || [];
    return {
      jobId: job._id,
      title: job.title,
      status: job.status,
      location: job.location,
      employer: job.employer,
      clientProfile: job.clientProfile,
      selectedWorker: job.selectedWorker,
      applicantCounts: {
        total: applicants.length,
        pending: applicants.filter((a) => a.status === 'pending').length,
        shortlisted: applicants.filter((a) => a.status === 'shortlisted').length,
        rejected: applicants.filter((a) => a.status === 'rejected').length,
        hired: applicants.filter((a) => a.status === 'hired').length,
      },
      hasComplianceSnapshot: Boolean(job.complianceSnapshot?.capturedAt),
      complianceEligible: job.complianceSnapshot?.eligible ?? null,
      updatedAt: job.updatedAt,
      createdAt: job.createdAt,
      expiresAt: job.expiresAt,
    };
  });

  return {
    assignments: rows,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: total > 0 ? Math.ceil(total / limitNum) : 0,
    },
  };
}

async function getAssignmentDetail(jobId) {
  const job = await Job.findById(jobId)
    .populate('employer', 'firstName lastName email')
    .populate('selectedWorker', 'firstName lastName email')
    .populate('clientProfile', 'organizationName accountType status ndisNumber preferences')
    .populate('applicants.worker', 'firstName lastName email profilePicture')
    .select(
      'title status location supportDetails applicants selectedWorker employer clientProfile complianceSnapshot createdAt updatedAt expiresAt',
    )
    .lean();
  if (!job) return null;
  return job;
}

/**
 * Verified/active clients that look ready but have no active marketplace engagement.
 */
async function listUnmatchedClients({ page = 1, limit = 25 } = {}) {
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(Math.max(Number(limit) || 25, 1), 100);

  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const [activeJobClientIds, recentFilledIds] = await Promise.all([
    Job.distinct('clientProfile', {
      status: { $in: ['open', 'in-progress'] },
      clientProfile: { $ne: null },
    }),
    Job.distinct('clientProfile', {
      status: 'filled',
      selectedWorker: { $ne: null },
      updatedAt: { $gte: since },
      clientProfile: { $ne: null },
    }),
  ]);
  const engagedSeen = new Set();
  const engagedIds = [];
  for (const id of [...activeJobClientIds, ...recentFilledIds]) {
    if (!id) continue;
    const key = String(id);
    if (engagedSeen.has(key)) continue;
    engagedSeen.add(key);
    engagedIds.push(id);
  }

  const baseFilter = {
    status: { $in: ['verified', 'active'] },
    isDeleted: { $ne: true },
    'flags.onHold': { $ne: true },
    ...(engagedIds.length ? { _id: { $nin: engagedIds } } : {}),
  };

  // Backfill readinessSummary for a small uncached slice so indexed path grows over time
  const uncached = await ClientProfile.find({
    ...baseFilter,
    $or: [
      { readinessSummary: { $exists: false } },
      { 'readinessSummary.readyForMatching': null },
    ],
  })
    .sort({ updatedAt: -1 })
    .limit(40)
    .select(
      'user accountType organizationName status ndisNumber address preferences consents profileCompleteness flags documents',
    )
    .lean();

  for (const client of uncached) {
    await evaluateAndCacheClientReadiness(client);
  }

  const readyFilter = {
    ...baseFilter,
    'readinessSummary.readyForMatching': true,
  };

  const skip = (pageNum - 1) * limitNum;
  const [total, clients] = await Promise.all([
    ClientProfile.countDocuments(readyFilter),
    ClientProfile.find(readyFilter)
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .select(
        'user accountType organizationName status ndisNumber address preferences consents profileCompleteness flags documents jobsActive readinessSummary',
      )
      .populate('user', 'firstName lastName email')
      .lean(),
  ]);

  // Fallback for DBs with no readiness cache yet
  if (total === 0 && clients.length === 0) {
    const SCAN_CAP = 250;
    const candidates = await ClientProfile.find(baseFilter)
      .sort({ updatedAt: -1 })
      .limit(SCAN_CAP)
      .select(
        'user accountType organizationName status ndisNumber address preferences consents profileCompleteness flags documents jobsActive',
      )
      .populate('user', 'firstName lastName email')
      .lean();

    const unmatched = [];
    for (const client of candidates) {
      const readiness = await evaluateAndCacheClientReadiness(client);
      if (!readiness.readyForMatching) continue;
      unmatched.push({
        clientProfileId: client._id,
        user: client.user,
        accountType: client.accountType,
        organizationName: client.organizationName,
        status: client.status,
        ndisNumber: client.ndisNumber,
        suburb: client.address?.suburb,
        jobsActive: client.jobsActive ?? 0,
        readiness: {
          readyForMatching: readiness.readyForMatching,
          blockerCount: readiness.blockers.length,
          warningCount: readiness.warnings.length,
          blockers: readiness.blockers,
        },
      });
    }

    const slice = unmatched.slice(skip, skip + limitNum);
    return {
      clients: slice,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: unmatched.length,
        totalPages: unmatched.length > 0 ? Math.ceil(unmatched.length / limitNum) : 0,
        scanned: candidates.length,
        scanCapped: candidates.length >= SCAN_CAP,
        source: 'scan-fallback',
      },
    };
  }

  const rows = clients.map((client) => {
    const cached = client.readinessSummary || {};
    return {
      clientProfileId: client._id,
      user: client.user,
      accountType: client.accountType,
      organizationName: client.organizationName,
      status: client.status,
      ndisNumber: client.ndisNumber,
      suburb: client.address?.suburb,
      jobsActive: client.jobsActive ?? 0,
      readiness: {
        readyForMatching: true,
        blockerCount: (cached.blockerCodes || []).length,
        warningCount: (cached.warningCodes || []).length,
        blockers: (cached.blockerCodes || []).map((code) => ({ code })),
      },
    };
  });

  return {
    clients: rows,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: total > 0 ? Math.ceil(total / limitNum) : 0,
      scanned: uncached.length,
      scanCapped: false,
      source: 'readinessSummary',
    },
  };
}

async function getUtilizationSummary() {
  const [
    openJobs,
    inProgressJobs,
    filledJobs,
    cancelledJobs,
    workersTotal,
    workersWithSlots,
    workersEligibleCache,
    hiredWorkerIds,
    shortlistedPending,
  ] = await Promise.all([
    Job.countDocuments({ status: 'open' }),
    Job.countDocuments({ status: 'in-progress' }),
    Job.countDocuments({ status: 'filled' }),
    Job.countDocuments({ status: 'cancelled' }),
    WorkerProfile.countDocuments({}),
    WorkerProfile.countDocuments({ 'matchIndex.slotCount': { $gt: 0 } }),
    WorkerProfile.countDocuments({ 'eligibilitySummary.eligible': true }),
    Job.distinct('selectedWorker', {
      status: { $in: ['filled', 'in-progress', 'open'] },
      selectedWorker: { $ne: null },
    }),
    Job.aggregate([
      { $match: { status: { $in: ['open', 'in-progress'] } } },
      { $unwind: '$applicants' },
      {
        $group: {
          _id: '$applicants.status',
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const applicantByStatus = Object.fromEntries(
    shortlistedPending.map((r) => [r._id, r.count]),
  );

  const hiredActive = hiredWorkerIds.filter(Boolean).length;
  const utilizationRate =
    workersWithSlots > 0 ? Math.round((hiredActive / workersWithSlots) * 1000) / 10 : 0;

  return {
    jobs: {
      open: openJobs,
      inProgress: inProgressJobs,
      filled: filledJobs,
      cancelled: cancelledJobs,
      activePipeline: openJobs + inProgressJobs,
    },
    workers: {
      total: workersTotal,
      withAvailability: workersWithSlots,
      eligibleCached: workersEligibleCache,
      currentlyAssigned: hiredActive,
      utilizationRatePercent: utilizationRate,
    },
    applicants: {
      pending: applicantByStatus.pending || 0,
      shortlisted: applicantByStatus.shortlisted || 0,
      rejected: applicantByStatus.rejected || 0,
      hired: applicantByStatus.hired || 0,
    },
    evaluatedAt: new Date(),
  };
}

async function listWorkerAvailability({ day, search = '', page = 1, limit = 25 } = {}) {
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const skip = (pageNum - 1) * limitNum;

  const query = {};
  if (day) {
    query['matchIndex.availableDays'] = String(day);
  }
  if (search) {
    query.$or = [
      { firstName: { $regex: search, $options: 'i' } },
      { lastName: { $regex: search, $options: 'i' } },
      { 'matchIndex.suburb': { $regex: search, $options: 'i' } },
      { 'availability.suburb': { $regex: search, $options: 'i' } },
    ];
  }

  const [total, workers] = await Promise.all([
    WorkerProfile.countDocuments(query),
    WorkerProfile.find(query)
      .sort({ 'matchIndex.slotCount': -1, updatedAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate('user', 'firstName lastName email active accountLocked')
      .select(
        'firstName lastName matchIndex availability eligibilitySummary verificationStatus profileCompleteness user',
      )
      .lean(),
  ]);

  const rows = workers.map((w) => {
    const mi = w.matchIndex || {};
    const slots = w.availability?.customTimeSlots || [];
    return {
      workerProfileId: w._id,
      user: w.user,
      name:
        [w.firstName || w.user?.firstName, w.lastName || w.user?.lastName]
          .filter(Boolean)
          .join(' ') || 'Worker',
      suburb: mi.suburb || w.availability?.suburb || null,
      slotCount: mi.slotCount ?? slots.length,
      availableDays: mi.availableDays || [],
      kmWillingToTravel: mi.kmWillingToTravel ?? w.availability?.kmWillingToTravel ?? null,
      eligible: w.eligibilitySummary?.eligible ?? null,
      verificationOverall: w.verificationStatus?.overall || null,
      completeness: w.profileCompleteness?.percentage ?? null,
      sampleSlots: slots.slice(0, 6).map((s) => ({
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
      })),
    };
  });

  return {
    workers: rows,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: total > 0 ? Math.ceil(total / limitNum) : 0,
    },
    filters: { day: day || null, search: search || null },
  };
}

module.exports = {
  listAssignments,
  getAssignmentDetail,
  listUnmatchedClients,
  getUtilizationSummary,
  listWorkerAvailability,
};
