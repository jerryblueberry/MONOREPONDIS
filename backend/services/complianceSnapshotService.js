/**
 * Compliance snapshot at hire/fill time (Phase 3).
 * Frozen copy of eligibility + screening signals — not re-evaluated later.
 */

const WorkerProfile = require('../models/worker-profile-model');
const {
  evaluateWorkerEligibility,
  cacheEligibilitySummary,
} = require('./workerComplianceEvaluationService');

/**
 * @param {object} opts
 * @param {string|import('mongoose').Types.ObjectId} [opts.workerUserId]
 * @param {string|import('mongoose').Types.ObjectId} [opts.workerProfileId]
 * @param {string|import('mongoose').Types.ObjectId} [opts.jobId]
 * @param {'hire'|'fill'|'admin'} [opts.triggeredBy]
 * @param {boolean} [opts.requireNdisScreening]
 * @param {string} [opts.serviceType] Phase 4 ComplianceRequirement context
 * @param {string} [opts.jurisdiction] Phase 4 ComplianceRequirement context
 */
async function buildComplianceSnapshot(opts = {}) {
  const {
    workerUserId,
    workerProfileId,
    jobId = null,
    triggeredBy = 'hire',
    requireNdisScreening = false,
    serviceType,
    jurisdiction,
  } = opts;

  let profileId = workerProfileId;
  if (!profileId && workerUserId) {
    const profile = await WorkerProfile.findOne({ user: workerUserId }).select('_id').lean();
    profileId = profile?._id;
  }
  if (!profileId) {
    return {
      capturedAt: new Date(),
      policyVersion: 'v1-static',
      eligible: false,
      blockers: [{ code: 'NO_WORKER', reason: 'Worker profile not found for snapshot' }],
      warnings: [],
      dimensions: {},
      matchIndex: null,
      workerUserId: workerUserId ? String(workerUserId) : null,
      workerProfileId: null,
      jobId: jobId ? String(jobId) : null,
      triggeredBy,
    };
  }

  const decision = await evaluateWorkerEligibility({
    workerProfileId: profileId,
    requireNdisScreening,
    serviceType: serviceType || undefined,
    jurisdiction: jurisdiction || undefined,
  });
  cacheEligibilitySummary(profileId, decision).catch(() => {});

  const profile = await WorkerProfile.findById(profileId)
    .select('matchIndex user verificationStatus')
    .lean();
  const mi = profile?.matchIndex || {};

  return {
    capturedAt: new Date(),
    policyVersion: decision.policyVersion || 'v1-static',
    eligible: Boolean(decision.eligible),
    blockers: decision.blockers || [],
    warnings: decision.warnings || [],
    dimensions: decision.dimensions || {},
    matchIndex: {
      hasNdisScreening: !!mi.hasNdisScreening,
      hasPoliceCheck: !!mi.hasPoliceCheck,
      hasWwcc: !!mi.hasWwcc,
      screeningExpiry: mi.screeningExpiry || null,
      policeCheckExpiry: mi.policeCheckExpiry || null,
      matchabilityScore: mi.matchabilityScore ?? null,
      slotCount: mi.slotCount ?? 0,
    },
    verificationOverall: profile?.verificationStatus?.overall || null,
    workerUserId: workerUserId
      ? String(workerUserId)
      : profile?.user
        ? String(profile.user)
        : null,
    workerProfileId: String(profileId),
    jobId: jobId ? String(jobId) : null,
    triggeredBy,
  };
}

/**
 * Attach snapshot onto a Job document (mutates; caller saves).
 */
function deriveJobRequirementContext(job = {}) {
  const categories = job.supportDetails?.categories || [];
  const serviceType = categories[0] || null;
  const jurisdiction =
    job.location?.state ||
    (Array.isArray(job.supportDetails?.serviceRegions)
      ? job.supportDetails.serviceRegions[0]
      : null) ||
    null;
  return { serviceType, jurisdiction };
}

async function attachComplianceSnapshot(job, opts = {}) {
  const workerUserId = opts.workerUserId || job.selectedWorker;
  const derived = deriveJobRequirementContext(job);
  const snapshot = await buildComplianceSnapshot({
    workerUserId,
    jobId: job._id,
    triggeredBy: opts.triggeredBy || 'hire',
    requireNdisScreening: opts.requireNdisScreening,
    serviceType: opts.serviceType || derived.serviceType || undefined,
    jurisdiction: opts.jurisdiction || derived.jurisdiction || undefined,
  });
  job.complianceSnapshot = snapshot;
  if (typeof job.markModified === 'function') {
    job.markModified('complianceSnapshot');
  }
  return snapshot;
}

module.exports = {
  buildComplianceSnapshot,
  attachComplianceSnapshot,
};
