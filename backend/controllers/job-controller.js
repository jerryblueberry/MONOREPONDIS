/**
 * Minimal Job CRUD for talent-pool loop.
 * Matching uses Job.findMatchingWorkers → WorkerProfile.matchIndex.
 */
const asyncHandler = require('express-async-handler');
const Job = require('../models/job-model');
const ClientProfile = require('../models/client-profile-model');
const WorkerProfile = require('../models/worker-profile-model');
const AppError = require('../utils/appError');
const workerAuditService = require('../services/workerAuditService');

function slugify(title) {
  const base = String(title || 'job')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 60);
  return `${base}-${Date.now().toString(36)}`;
}

function assertClientCanPost(clientProfile) {
  const status = String(clientProfile?.status || '').toLowerCase();
  if (status !== 'verified' && status !== 'active') {
    throw new AppError('Client must be verified before posting jobs', 403);
  }
}

async function resolveJobClientProfile(req) {
  const orgId = req.headers['x-org-profile-id'] || req.query.orgProfileId;
  const userId = String(req.user._id);
  let clientProfile;
  if (orgId) {
    clientProfile = await ClientProfile.findById(orgId);
    if (!clientProfile) throw new AppError('Organisation profile not found', 404);
    const isOwner = String(clientProfile.user) === userId;
    const member = (clientProfile.organizationMembers || []).find(
      (m) => String(m.user) === userId && m.status === 'active',
    );
    if (!isOwner && !member) {
      throw new AppError('Not an active member of this organisation', 403);
    }
    if (!isOwner && member?.permissions?.canPostJobs !== true) {
      throw new AppError('Missing permission: canPostJobs', 403);
    }
  } else {
    clientProfile = await ClientProfile.findOne({ user: req.user._id });
  }
  if (!clientProfile) throw new AppError('Client profile not found', 404);
  return clientProfile;
}

/** Prefill job fields from client preferences when omitted. */
function prefsDefaults(clientProfile, body = {}) {
  const prefs = clientProfile.preferences || {};
  const address = clientProfile.address || {};
  return {
    title: body.title,
    description: body.description,
    jobType: body.jobType || 'casual',
    category: body.category || prefs.supportCategories?.[0] || 'core_supports',
    startDate: body.startDate || new Date(),
    endDate: body.endDate,
    location: {
      suburb: body.location?.suburb || address.suburb || '',
      state: body.location?.state || address.state || 'WA',
      postcode: body.location?.postcode || address.postcode,
      street: body.location?.street || address.street,
    },
    hourlyRate: {
      min: body.hourlyRate?.min ?? 30,
      max: body.hourlyRate?.max ?? 60,
    },
    supportDetails: {
      categories:
        body.supportDetails?.categories ||
        prefs.supportCategories ||
        ['core_supports'],
      serviceRegions:
        body.supportDetails?.serviceRegions ||
        prefs.preferredRegions ||
        (address.state ? [address.state] : ['WA']),
      ndis: body.supportDetails?.ndis || {
        registered: Boolean(clientProfile.ndisNumber),
        planNumber: clientProfile.ndisNumber || undefined,
      },
    },
    workerCriteria: {
      required: {
        skills:
          body.workerCriteria?.required?.skills ||
          prefs.supportCategories ||
          ['Personal Care'],
        experienceLevel: body.workerCriteria?.required?.experienceLevel || 'any',
        backgroundCheck: body.workerCriteria?.required?.backgroundCheck || {
          required: true,
          type: 'ndis_screening',
        },
      },
      preferred: {
        gender: body.workerCriteria?.preferred?.gender || prefs.preferredGender || 'any',
      },
    },
    schedule: body.schedule || [],
    status: body.status || 'draft',
  };
}

exports.createJob = asyncHandler(async (req, res) => {
  const clientProfile = await resolveJobClientProfile(req);
  assertClientCanPost(clientProfile);

  const defaults = prefsDefaults(clientProfile, req.body);
  if (!defaults.title?.trim() || !defaults.description?.trim()) {
    throw new AppError('Title and description are required', 400);
  }
  if (!defaults.location.suburb || !defaults.location.state) {
    throw new AppError('Location suburb and state are required', 400);
  }

  const job = await Job.create({
    ...defaults,
    employer: req.user._id,
    clientProfile: clientProfile._id,
    slug: slugify(defaults.title),
  });

  workerAuditService
    .logSectionUpdate({
      userId: req.user._id,
      profileId: clientProfile._id,
      section: 'job',
      action: 'created',
      description: `Job created: ${job.title}`,
      changes: { jobId: job._id, status: job.status },
    })
    .catch(() => {});

  ClientProfile.updateOne(
    { _id: clientProfile._id },
    {
      $inc: { 'engagementMetrics.jobsPosted': 1 },
      $set: { 'engagementMetrics.lastJobPostedAt': new Date() },
    },
  ).catch(() => {});

  res.status(201).json({ success: true, data: job });
});

exports.listMyJobs = asyncHandler(async (req, res) => {
  const jobs = await Job.find({ employer: req.user._id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ success: true, data: jobs });
});

exports.getJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id).lean();
  if (!job) throw new AppError('Job not found', 404);
  res.json({ success: true, data: job });
});

exports.publishJob = asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.id, employer: req.user._id });
  if (!job) throw new AppError('Job not found', 404);

  if (!job.isReadyToPost) {
    throw new AppError(
      'Job is missing required fields for publishing (categories, regions, skills, rate, location)',
      400
    );
  }

  job.status = 'open';
  if (!job.expiresAt) {
    job.expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  }
  await job.save();

  ClientProfile.updateOne(
    { _id: job.clientProfile },
    { $inc: { 'engagementMetrics.jobsActive': 1 } },
  ).catch(() => {});

  res.json({ success: true, data: job });
});

exports.updateJob = asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.id, employer: req.user._id });
  if (!job) throw new AppError('Job not found', 404);
  if (job.status === 'filled' || job.status === 'cancelled') {
    throw new AppError('Cannot update a closed job', 400);
  }

  const allowed = [
    'title',
    'description',
    'jobType',
    'category',
    'startDate',
    'endDate',
    'location',
    'hourlyRate',
    'supportDetails',
    'workerCriteria',
    'schedule',
  ];
  for (const key of allowed) {
    if (req.body[key] !== undefined) job[key] = req.body[key];
  }
  await job.save();
  res.json({ success: true, data: job });
});

const bumpJobsActive = async (clientProfileId, delta) => {
  if (!clientProfileId || !delta) return;
  if (delta < 0) {
    await ClientProfile.updateOne(
      { _id: clientProfileId, 'engagementMetrics.jobsActive': { $gte: 1 } },
      { $inc: { 'engagementMetrics.jobsActive': delta } },
    ).catch(() => {});
    return;
  }
  await ClientProfile.updateOne(
    { _id: clientProfileId },
    { $inc: { 'engagementMetrics.jobsActive': delta } },
  ).catch(() => {});
};

/**
 * POST /jobs/:id/cancel — close an open/draft job and decrement jobsActive if it was open.
 */
exports.cancelJob = asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.id, employer: req.user._id });
  if (!job) throw new AppError('Job not found', 404);
  if (job.status === 'cancelled') {
    return res.json({ success: true, data: job, message: 'Already cancelled' });
  }
  if (job.status === 'filled') {
    throw new AppError('Filled jobs cannot be cancelled', 400);
  }

  const wasOpen = job.status === 'open' || job.status === 'in-progress';
  job.status = 'cancelled';
  await job.save();
  if (wasOpen) await bumpJobsActive(job.clientProfile, -1);

  res.json({ success: true, data: job, message: 'Job cancelled' });
});

/**
 * POST /jobs/:id/fill — mark job filled (hire) and decrement jobsActive if it was open.
 * Body: { workerUserId? } optional selected worker.
 */
exports.fillJob = asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.id, employer: req.user._id });
  if (!job) throw new AppError('Job not found', 404);
  if (job.status === 'filled') {
    return res.json({ success: true, data: job, message: 'Already filled' });
  }
  if (job.status === 'cancelled' || job.status === 'expired') {
    throw new AppError('Cannot fill a closed job', 400);
  }

  const wasOpen = job.status === 'open' || job.status === 'in-progress';
  job.status = 'filled';
  if (req.body.workerUserId) {
    job.selectedWorker = req.body.workerUserId;
  }
  if (job.selectedWorker) {
    const { attachComplianceSnapshot } = require('../services/complianceSnapshotService');
    const bg = job.workerCriteria?.required?.backgroundCheck || {};
    const requireNdis =
      bg.required === true && String(bg.type || '').toLowerCase().includes('ndis');
    await attachComplianceSnapshot(job, {
      workerUserId: job.selectedWorker,
      triggeredBy: 'fill',
      requireNdisScreening: requireNdis,
    });
  }
  await job.save();
  if (wasOpen) await bumpJobsActive(job.clientProfile, -1);

  res.json({ success: true, data: job, message: 'Job marked as filled' });
});

exports.getJobMatches = asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.id, employer: req.user._id });
  if (!job) throw new AppError('Job not found', 404);

  const workers = await Job.findMatchingWorkers(job._id, {
    limit: Math.min(parseInt(req.query.limit, 10) || 20, 50),
  });

  res.json({
    success: true,
    data: {
      jobId: job._id,
      workers,
      count: workers.length,
    },
  });
});

/** Worker: open jobs scored via matchIndex. */
exports.listAvailableJobs = asyncHandler(async (req, res) => {
  const workerProfile = await WorkerProfile.findOne({ user: req.user._id }).lean();
  if (!workerProfile) throw new AppError('Worker profile not found', 404);

  const mi = workerProfile.matchIndex || {};
  if (mi.screeningExpiry && new Date(mi.screeningExpiry) < new Date()) {
    return res.status(403).json({
      success: false,
      message: 'NDIS worker screening has expired. Update certifications before browsing jobs.',
      code: 'SCREENING_EXPIRED',
    });
  }

  const jobs = await Job.find({
    status: 'open',
    $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  const workerUserId = String(req.user._id);
  const scored = jobs.map((job) => {
    let score = 40;
    const skills = job.workerCriteria?.required?.skills || [];
    const workerSkills = new Set(
      (mi.skillTags || workerProfile.skillTags || []).map((s) => String(s).toLowerCase())
    );
    if (skills.length) {
      const hits = skills.filter((s) => workerSkills.has(String(s).toLowerCase())).length;
      score += Math.round((hits / skills.length) * 40);
    }
    if (mi.hasNdisScreening) score += 10;
    if (mi.suburb && job.location?.suburb) {
      if (
        String(mi.suburb).toLowerCase() === String(job.location.suburb).toLowerCase()
      ) {
        score += 10;
      }
    }

    const myApplication = (job.applicants || []).find(
      (applicant) => String(applicant.worker) === workerUserId
    );
    const { applicants, ...safeJob } = job;
    const applicationStatus = myApplication?.status || null;
    const canWithdraw = Boolean(
      myApplication
      && ['pending', 'shortlisted'].includes(String(applicationStatus || 'pending').toLowerCase())
    );

    return {
      ...safeJob,
      matchScore: Math.min(100, score),
      hasApplied: Boolean(myApplication),
      applicationStatus,
      appliedAt: myApplication?.appliedAt || null,
      canWithdraw,
      applicantCount: Array.isArray(applicants) ? applicants.length : 0,
    };
  });

  scored.sort((a, b) => b.matchScore - a.matchScore);

  res.json({
    success: true,
    data: scored,
    meta: {
      matchabilityScore: mi.matchabilityScore ?? null,
      screening: {
        hasNdisScreening: !!mi.hasNdisScreening,
        hasPoliceCheck: !!mi.hasPoliceCheck,
        hasWwcc: !!mi.hasWwcc,
      },
    },
  });
});

exports.applyToJob = asyncHandler(async (req, res) => {
  const workerProfile = await WorkerProfile.findOne({ user: req.user._id });
  if (!workerProfile) throw new AppError('Worker profile not found', 404);

  const job = await Job.findById(req.params.id);
  if (!job || job.status !== 'open') {
    throw new AppError('Job is not open for applications', 400);
  }

  const bg = job.workerCriteria?.required?.backgroundCheck || {};
  const requireNdis =
    bg.required === true &&
    String(bg.type || '').toLowerCase().includes('ndis');

  const {
    evaluateWorkerEligibility,
    cacheEligibilitySummary,
  } = require('../services/workerComplianceEvaluationService');
  let enforceApply = true;
  try {
    const { getSettings } = require('../services/platformSettingsService');
    const settings = await getSettings();
    enforceApply = settings?.matching?.enforceEligibilityOnApply !== false;
  } catch {
    enforceApply = true;
  }
  const decision = await evaluateWorkerEligibility({
    workerProfileId: workerProfile._id,
    requireNdisScreening: requireNdis,
    requireScreeningOrPolice: !requireNdis,
  });
  cacheEligibilitySummary(workerProfile._id, decision).catch(() => {});

  if (enforceApply && !decision.eligible) {
    const first = decision.blockers?.[0];
    throw new AppError(
      first?.reason || 'You are not eligible to apply for this job yet.',
      403,
      'fail',
      true,
      'NOT_ELIGIBLE'
    );
  }

  const alreadyApplied = (job.applicants || []).some(
    (applicant) => String(applicant.worker) === String(req.user._id)
  );
  if (alreadyApplied) {
    throw AppError.conflict(
      'You have already applied for this job.',
      'ALREADY_APPLIED'
    );
  }

  // applicants.worker refs User (not WorkerProfile)
  try {
    await job.addApplicant(req.user._id, workerProfile.toObject());
  } catch (error) {
    if (error?.code === 'ALREADY_APPLIED' || error?.statusCode === 409) {
      throw AppError.conflict(
        error.message || 'You have already applied for this job.',
        'ALREADY_APPLIED'
      );
    }
    throw error;
  }

  workerAuditService
    .logMatchInvite({
      clientUserId: job.employer,
      workerProfileId: workerProfile._id,
      workerUserId: req.user._id,
      jobId: job._id,
      action: 'applied',
      meta: { title: job.title },
    })
    .catch(() => {});

  res.json({
    success: true,
    message: 'Application submitted',
    data: { jobId: job._id, applicationStatus: 'pending' },
  });
});

/**
 * DELETE /jobs/:id/apply — worker withdraws their application
 */
exports.withdrawFromJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) throw new AppError('Job not found', 404);

  if (job.status !== 'open') {
    throw new AppError(
      'This job is no longer open, so the application cannot be withdrawn.',
      400,
      'fail',
      true,
      'JOB_NOT_OPEN'
    );
  }

  try {
    await job.withdrawApplicant(req.user._id);
  } catch (error) {
    if (error?.code === 'APPLICATION_NOT_FOUND' || error?.statusCode === 404) {
      throw AppError.notFound(
        error.message || 'You have not applied for this job.',
        'APPLICATION_NOT_FOUND'
      );
    }
    if (error?.code === 'APPLICATION_LOCKED' || error?.code === 'APPLICATION_CLOSED') {
      throw new AppError(error.message, 400, 'fail', true, error.code);
    }
    if (error?.isOperational && error?.statusCode) {
      throw new AppError(error.message, error.statusCode, 'fail', true, error.code);
    }
    throw error;
  }

  res.json({
    success: true,
    message: 'Application withdrawn',
    data: { jobId: job._id, hasApplied: false },
  });
});

/**
 * GET /jobs/:id/applicants — client lists applicants for their job
 */
exports.listApplicants = asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.id, employer: req.user._id })
    .populate('applicants.worker', 'firstName lastName email profilePicture')
    .lean();
  if (!job) throw new AppError('Job not found', 404);

  const applicants = job.applicants || [];
  const userIds = applicants.map((a) => a.worker?._id || a.worker).filter(Boolean);
  const profiles = await WorkerProfile.find({ user: { $in: userIds } })
    .select('user matchIndex skillTags expectedHourlyRate availability.suburb eligibilitySummary verificationStatus')
    .lean();
  const byUser = new Map(profiles.map((p) => [String(p.user), p]));

  const enriched = applicants.map((a) => {
    const uid = String(a.worker?._id || a.worker);
    const profile = byUser.get(uid);
    return {
      ...a,
      workerUserId: uid,
      workerProfileId: profile?._id ? String(profile._id) : null,
      workerProfile: profile
        ? {
            skillTags: profile.skillTags,
            expectedHourlyRate: profile.expectedHourlyRate,
            suburb: profile.availability?.suburb || profile.matchIndex?.suburb,
            matchIndex: profile.matchIndex,
            eligibilitySummary: profile.eligibilitySummary,
            verificationStatus: profile.verificationStatus,
          }
        : null,
    };
  });

  res.json({
    success: true,
    data: { jobId: job._id, title: job.title, status: job.status, applicants: enriched },
  });
});

/**
 * PATCH /jobs/:id/applicants/:workerUserId — shortlist | reject | hire | pending
 * Body: { status, notes? }
 */
exports.updateApplicant = asyncHandler(async (req, res) => {
  const { status, notes } = req.body || {};
  const allowed = ['pending', 'shortlisted', 'rejected', 'hired'];
  if (!allowed.includes(status)) {
    throw new AppError(`status must be one of: ${allowed.join(', ')}`, 400);
  }

  const job = await Job.findOne({ _id: req.params.id, employer: req.user._id });
  if (!job) throw new AppError('Job not found', 404);
  if (job.status === 'cancelled' || job.status === 'expired') {
    throw new AppError('Cannot update applicants on a closed job', 400);
  }

  const workerUserId = req.params.workerUserId;
  const wasOpen = job.status === 'open' || job.status === 'in-progress';

  try {
    await job.updateApplicantStatus(workerUserId, status, notes || '');
  } catch (err) {
    throw new AppError(err.message || 'Applicant update failed', 400);
  }

  if (status === 'hired') {
    const { attachComplianceSnapshot } = require('../services/complianceSnapshotService');
    const bg = job.workerCriteria?.required?.backgroundCheck || {};
    const requireNdis =
      bg.required === true && String(bg.type || '').toLowerCase().includes('ndis');
    await attachComplianceSnapshot(job, {
      workerUserId,
      triggeredBy: 'hire',
      requireNdisScreening: requireNdis,
    });
    await job.save();
    if (wasOpen) {
      await bumpJobsActive(job.clientProfile, -1);
    }
  }

  const WorkerProfileModel = require('../models/worker-profile-model');
  const wp = await WorkerProfileModel.findOne({ user: workerUserId }).select('_id').lean();
  workerAuditService
    .logMatchInvite({
      clientUserId: req.user._id,
      workerProfileId: wp?._id,
      workerUserId,
      jobId: job._id,
      action: status,
      meta: { title: job.title, notes: notes || undefined },
    })
    .catch(() => {});

  res.json({
    success: true,
    message: `Applicant marked ${status}`,
    data: {
      jobId: job._id,
      status: job.status,
      selectedWorker: job.selectedWorker,
      applicants: job.applicants,
      complianceSnapshot: job.complianceSnapshot || null,
    },
  });
});
