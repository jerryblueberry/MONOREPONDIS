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
    return {
      ...job,
      matchScore: Math.min(100, score),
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

  const mi = workerProfile.matchIndex || {};
  if (mi.screeningExpiry && new Date(mi.screeningExpiry) < new Date()) {
    throw new AppError('NDIS worker screening has expired', 403);
  }

  if (!mi.hasNdisScreening && !mi.hasPoliceCheck) {
    throw new AppError(
      'Valid NDIS worker screening or police check is required to apply',
      403
    );
  }

  const job = await Job.findById(req.params.id);
  if (!job || job.status !== 'open') {
    throw new AppError('Job is not open for applications', 400);
  }

  await job.addApplicant(workerProfile._id, workerProfile.toObject());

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

  res.json({ success: true, message: 'Application submitted', data: { jobId: job._id } });
});
