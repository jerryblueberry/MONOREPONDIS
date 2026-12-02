const asyncHandler = require('express-async-handler');
const WorkerProfile = require('../models/worker-profile-model');
const {saveOnboardingProgress} = require('../services/worker-profile/onBoardingService');
const cloudinary = require('../utils/cloudinary');
const CertificationType = require('../models/certification-type-model');
const { deleteResource, deleteOwnedAsset, getResourceTypeFromUrl } = require('../utils/cloudinary');
const User = require('../models/user-model'); // Added for updateProfile
const AppError = require('../utils/appError');
const { onboardingLogger } = require('../config/logger');
const Notification = require('../models/notification-model');
const Timesheet = require('../models/TimeSheet/time-sheet-model');
const WorkerReference = require('../models/worker-reference-model');
const mongoose = require('mongoose');
const { parsePhoneNumberFromString } = require('libphonenumber-js');
const {
  getOverviewCache,
  setOverviewCache,
  invalidateOverviewCache,
} = require('../utils/overviewCache');
const emptyProfileStatus = () => ({
  verificationStatus: {
    overall: 'Unverified',
    identityVerified: false,
    backgroundCheckPassed: false,
    skillsVerified: false,
  },
  profileCompleteness: {
    percentage: 0,
    completedSections: {
      basicInfo: false,
      workHistory: false,
      references: false,
      availability: false,
      certifications: false,
      healthInformation: false,
    },
  },
  lastActiveDate: null,
  unverifiedCertifications: null,
});

const emptyOverview = () => ({
  onboardingComplete: false,
  verificationStatus: emptyProfileStatus().verificationStatus,
  profileCompleteness: 0,
  profileCompletenessDetail: {
    percentage: 0,
    completedSections: emptyProfileStatus().profileCompleteness.completedSections,
    nextStep: 1,
  },
  lastActiveDate: null,
  ratings: { average: 0, count: 0 },
  skills: { tagCount: 0, topTags: [] },
  certifications: {
    stats: { total: 0, verified: 0, pending: 0, rejected: 0, expiring: 0, expired: 0 },
    unverified: null,
    expiringNext: null,
    expiringWithin30Days: 0,
  },
  references: {
    stats: { total: 0, completed: 0, pending: 0, inProgress: 0, rejected: 0 },
    recent: [],
  },
  notifications: { unreadCount: 0, recent: [] },
  workHistory: { count: 0, currentRole: null, totalExperienceMonths: 0 },
  availability: {
    hasAvailability: false,
    location: null,
    suburb: null,
    kmWillingToTravel: null,
    weeklyHours: 0,
    slotCount: 0,
  },
  expectedHourlyRate: null,
  timesheets: {
    stats: { draft: 0, submitted: 0, pending_review: 0, approved: 0, rejected: 0 },
    recent: [],
    active: null,
    period: {
      last7Days: { hours: 0, pay: 0 },
      last30Days: { hours: 0, pay: 0 },
    },
  },
  alerts: [],
});

const NEXT_STEP_ORDER = [
  ['basicInfo', 1],
  ['workHistory', 1],
  ['availability', 2],
  ['references', 3],
  ['certifications', 4],
  ['healthInformation', 5],
];

const nextOnboardingStep = (completedSections = {}) => {
  for (const [section, step] of NEXT_STEP_ORDER) {
    if (!completedSections[section]) return step;
  }
  return null;
};

const slotMinutes = (startTime, endTime) => {
  if (!startTime || !endTime) return 0;
  const [sh, sm] = String(startTime).split(':').map(Number);
  const [eh, em] = String(endTime).split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0;
  return Math.max(0, eh * 60 + em - (sh * 60 + sm));
};

const experienceMonthsFromJobs = (jobs = []) => {
  let total = 0;
  const now = new Date();
  for (const job of jobs) {
    if (!job?.startDate) continue;
    const start = new Date(job.startDate);
    if (Number.isNaN(start.getTime())) continue;
    const end = job.current
      ? now
      : job.endDate
        ? new Date(job.endDate)
        : null;
    if (!end || Number.isNaN(end.getTime()) || end < start) continue;
    total += (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  }
  return Math.max(0, total);
};

const daysUntil = (date) => {
  if (!date) return null;
  const target = new Date(date);
  if (Number.isNaN(target.getTime())) return null;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.round((target - start) / (1000 * 60 * 60 * 24));
};

// CertificationType names change rarely — keep a process-local map warm.
let certTypeNameCache = null;
let certTypeNameCacheAt = 0;
const CERT_TYPE_NAME_TTL_MS = 10 * 60 * 1000;

const getCertTypeNameMap = async () => {
  if (certTypeNameCache && Date.now() - certTypeNameCacheAt < CERT_TYPE_NAME_TTL_MS) {
    return certTypeNameCache;
  }
  const types = await CertificationType.find({}).select('name').lean();
  certTypeNameCache = new Map(types.map((type) => [String(type._id), type.name]));
  certTypeNameCacheAt = Date.now();
  return certTypeNameCache;
};

// Get the Profile Status
exports.getStatus = asyncHandler(async (req, res) => {
  // REMOVED: Verbose "started" logging (httpLogger already captures request start)
  const userId = req.user._id; // assuming auth middleware sets req.user
  const profile = await WorkerProfile.findOne({ user: userId })
    .select('verificationStatus profileCompleteness lastActiveDate certifications.verificationStatus certifications.rejectionReason certifications.certificationType otherCertifications.verificationStatus otherCertifications.rejectionReason otherCertifications.certificationTitle')
    .populate('certifications.certificationType', 'name')
    .lean();

  if (!profile) {
    return res.status(200).json(emptyProfileStatus());
  }

  // Get unverified certificates information
  const unverifiedCertifications = [];
  const certifications = profile.certifications || [];
  const otherCertifications = profile.otherCertifications || [];

  // Check regular certifications
  for (const cert of certifications) {
    if (cert.verificationStatus !== 'Verified') {
      const certType = cert.certificationType;
      unverifiedCertifications.push({
        type: 'certification',
        name: certType?.name || 'Certification',
        status: cert.verificationStatus,
        rejectionReason: cert.rejectionReason || null
      });
    }
  }

  // Check other certifications
  for (const cert of otherCertifications) {
    if (cert.verificationStatus !== 'Verified') {
      unverifiedCertifications.push({
        type: 'otherCertification',
        name: cert.certificationTitle || 'Other Certification',
        status: cert.verificationStatus,
        rejectionReason: cert.rejectionReason || null
      });
    }
  }

  req.log?.info('Onboarding getStatus success');
  res.status(200).json({
    verificationStatus: profile.verificationStatus,
    profileCompleteness: profile.profileCompleteness,
    lastActiveDate: profile.lastActiveDate,
    unverifiedCertifications: unverifiedCertifications.length > 0 ? unverifiedCertifications : null
  });
});

// Get Worker Overview Dashboard - Aggregated analytics for the worker overview page
exports.getOverview = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const workerObjectId = mongoose.Types.ObjectId.isValid(userId)
    ? new mongoose.Types.ObjectId(userId)
    : userId;

  // Hot path: serve warm payload without re-hitting Atlas (304 still paid DB before).
  const cachedPayload = getOverviewCache(userId);
  if (cachedPayload) {
    res.set('Cache-Control', 'private, max-age=30');
    res.set('X-Overview-Cache', 'HIT');
    return res.status(200).json(cachedPayload);
  }

  const now = new Date();
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  // Profile + facets + cert-type names in one parallel wave (no sequential populate RTT).
  const [profile, referenceFacet, notificationFacet, timesheetFacet, certTypeNameById] = await Promise.all([
    WorkerProfile.findOne({ user: userId })
      .select([
        'verificationStatus',
        'profileCompleteness',
        'onboardingComplete',
        // Required for hasMandatoryCertifications during applyFreshCompleteness —
        // omitting residencyStatus falsely marks certifications incomplete and
        // persists that downgrade back to Mongo on every overview hit.
        'residencyStatus',
        'certifications.verificationStatus',
        'certifications.rejectionReason',
        'certifications.expiryDate',
        'certifications.certificationType',
        'otherCertifications.verificationStatus',
        'otherCertifications.rejectionReason',
        'otherCertifications.expiryDate',
        'otherCertifications.certificationTitle',
        'workHistory.title',
        'workHistory.company',
        'workHistory.current',
        'workHistory.startDate',
        'workHistory.endDate',
        'references',
        'languages',
        'CV',
        'healthInformation',
        'availability',
        'expectedHourlyRate',
        'ratings',
        'skillTags',
        'lastActiveDate',
      ].join(' '))
      .lean(),
    WorkerReference.aggregate([
      { $match: { worker: workerObjectId } },
      {
        $facet: {
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          recent: [
            { $sort: { createdAt: -1 } },
            { $limit: 5 },
            {
              $project: {
                status: 1,
                'referenceInfo.name': 1,
                'referenceInfo.company': 1,
                'progress.percentageComplete': 1,
                createdAt: 1,
              },
            },
          ],
        },
      },
    ]),
    Notification.aggregate([
      { $match: { recipient: workerObjectId } },
      {
        $facet: {
          unreadCount: [
            { $match: { read: false } },
            { $count: 'count' },
          ],
          recent: [
            { $match: { createdAt: { $gte: sevenDaysAgo } } },
            { $sort: { createdAt: -1 } },
            { $limit: 5 },
            {
              $project: {
                title: 1,
                message: 1,
                type: 1,
                read: 1,
                priority: 1,
                createdAt: 1,
              },
            },
          ],
        },
      },
    ]),
    Timesheet.aggregate([
      { $match: { workerId: workerObjectId } },
      {
        $facet: {
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          period: [
            {
              $match: {
                status: { $in: ['approved', 'submitted', 'pending_review'] },
                clockIn: { $gte: thirtyDaysAgo },
              },
            },
            {
              $group: {
                _id: null,
                hours30: { $sum: { $ifNull: ['$totalHours', 0] } },
                pay30: { $sum: { $ifNull: ['$totalPay', 0] } },
                hours7: {
                  $sum: {
                    $cond: [
                      { $gte: ['$clockIn', sevenDaysAgo] },
                      { $ifNull: ['$totalHours', 0] },
                      0,
                    ],
                  },
                },
                pay7: {
                  $sum: {
                    $cond: [
                      { $gte: ['$clockIn', sevenDaysAgo] },
                      { $ifNull: ['$totalPay', 0] },
                      0,
                    ],
                  },
                },
              },
            },
          ],
          recent: [
            { $sort: { createdAt: -1 } },
            { $limit: 5 },
            {
              $project: {
                status: 1,
                clockIn: 1,
                clockOut: 1,
                totalHours: 1,
                totalPay: 1,
                clientName: 1,
                createdAt: 1,
              },
            },
          ],
          active: [
            {
              $match: {
                $or: [{ clockOut: null }, { clockOut: { $exists: false } }],
                status: { $in: ['draft', 'submitted', 'pending_review'] },
              },
            },
            { $sort: { clockIn: -1 } },
            { $limit: 1 },
            {
              $project: {
                status: 1,
                clockIn: 1,
                clientName: 1,
                totalHours: 1,
              },
            },
          ],
        },
      },
    ]),
    getCertTypeNameMap(),
  ]);

  if (!profile) {
    const empty = emptyOverview();
    setOverviewCache(userId, empty);
    res.set('Cache-Control', 'private, max-age=30');
    res.set('X-Overview-Cache', 'MISS');
    return res.status(200).json(empty);
  }

  const recentReferences = referenceFacet?.[0]?.recent || [];
  const referenceStatusCounts = referenceFacet?.[0]?.byStatus || [];
  const unreadNotifications = notificationFacet?.[0]?.unreadCount?.[0]?.count || 0;
  const recentNotifications = notificationFacet?.[0]?.recent || [];
  const recentTimesheets = timesheetFacet?.[0]?.recent || [];
  const timesheetCounts = timesheetFacet?.[0]?.byStatus || [];
  const timesheetPeriod = timesheetFacet?.[0]?.period || [];
  const activeTimesheet = timesheetFacet?.[0]?.active?.[0] || null;

  const allCertifications = [
    ...(profile.certifications || []),
    ...(profile.otherCertifications || []),
  ];
  const certStats = {
    total: allCertifications.length,
    verified: 0,
    pending: 0,
    rejected: 0,
    expiring: 0,
    expired: 0,
  };
  for (const cert of allCertifications) {
    const status = cert.verificationStatus;
    if (status === 'Verified') certStats.verified += 1;
    else if (status === 'Pending') certStats.pending += 1;
    else if (status === 'Rejected') certStats.rejected += 1;
    else if (status === 'Expiring Soon') certStats.expiring += 1;
    else if (status === 'Expired') certStats.expired += 1;
  }

  const certDisplayName = (cert) => (
    certTypeNameById.get(String(cert.certificationType))
    || cert.certificationTitle
    || 'Certification'
  );

  const unverifiedCerts = allCertifications
    .filter((c) => c.verificationStatus !== 'Verified')
    .map((c) => ({
      name: certDisplayName(c),
      status: c.verificationStatus,
      rejectionReason: c.rejectionReason || null,
      expiryDate: c.expiryDate || null,
    }))
    .slice(0, 5);

  const expiringCandidates = allCertifications
    .map((c) => {
      const days = daysUntil(c.expiryDate);
      if (days === null || days < 0 || days > 30) return null;
      if (c.verificationStatus === 'Expired') return null;
      return {
        name: certDisplayName(c),
        expiryDate: c.expiryDate,
        daysUntil: days,
        status: c.verificationStatus,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.daysUntil - b.daysUntil);

  const refCountByStatus = (referenceStatusCounts || []).reduce((acc, row) => {
    acc[row._id || 'unknown'] = row.count;
    return acc;
  }, {});
  const referenceStats = {
    total: Object.values(refCountByStatus).reduce((sum, n) => sum + n, 0),
    completed: refCountByStatus.Completed || 0,
    pending: (refCountByStatus.Pending || 0) + (refCountByStatus.EmailSent || 0),
    inProgress: (refCountByStatus.InProgress || 0) + (refCountByStatus.Viewed || 0),
    rejected: refCountByStatus.Rejected || 0,
  };

  const slots = profile.availability?.customTimeSlots || [];
  const weeklyMinutes = slots.reduce(
    (sum, slot) => sum + slotMinutes(slot.startTime, slot.endTime),
    0
  );
  const hasAvailability =
    slots.length > 0 && Boolean(profile.availability?.suburb);

  const jobs = profile.workHistory || [];
  const currentJob = jobs.find((job) => job.current) || jobs[0] || null;

  await applyFreshCompleteness(profile);
  const completedSections = profile.profileCompleteness?.completedSections || {};
  const percentage = profile.profileCompleteness?.percentage || 0;
  const nextStep = nextOnboardingStep(completedSections);

  const timesheetStats = (timesheetCounts || []).reduce((acc, row) => {
    acc[row._id || 'unknown'] = row.count;
    return acc;
  }, {});

  const periodRow = timesheetPeriod?.[0] || {};
  const period = {
    last7Days: {
      hours: Math.round((periodRow.hours7 || 0) * 10) / 10,
      pay: Math.round((periodRow.pay7 || 0) * 100) / 100,
    },
    last30Days: {
      hours: Math.round((periodRow.hours30 || 0) * 10) / 10,
      pay: Math.round((periodRow.pay30 || 0) * 100) / 100,
    },
  };

  const skillTags = Array.isArray(profile.skillTags) ? profile.skillTags.filter(Boolean) : [];

  const alerts = [];
  if (percentage < 100 && nextStep) {
    alerts.push({
      type: 'profile_section',
      priority: 'high',
      message: 'Finish your profile to unlock more work matches.',
      href: '/onboarding',
    });
  }
  if (certStats.rejected > 0 || certStats.expired > 0) {
    alerts.push({
      type: 'cert_issue',
      priority: 'high',
      message: 'Some certifications need attention.',
      href: '/my-certifications',
    });
  } else if ((certStats.pending || 0) > 0) {
    alerts.push({
      type: 'cert_issue',
      priority: 'medium',
      message: `${certStats.pending} certification${certStats.pending === 1 ? '' : 's'} awaiting review.`,
      href: '/my-certifications',
    });
  } else if (expiringCandidates.length > 0) {
    alerts.push({
      type: 'cert_expiry',
      priority: 'medium',
      message: `${expiringCandidates[0].name} expires in ${expiringCandidates[0].daysUntil} day${expiringCandidates[0].daysUntil === 1 ? '' : 's'}.`,
      href: '/my-certifications',
    });
  }
  if ((timesheetStats.draft || 0) > 0) {
    alerts.push({
      type: 'timesheet_draft',
      priority: 'medium',
      message: `You have ${timesheetStats.draft} draft timesheet${timesheetStats.draft === 1 ? '' : 's'} to submit.`,
      href: '/worker/timesheets',
    });
  }
  if (referenceStats.pending > 0 || referenceStats.inProgress > 0) {
    alerts.push({
      type: 'reference_pending',
      priority: 'low',
      message: 'Reference checks are still in progress.',
      href: '/work-history',
    });
  }
  if (!hasAvailability && percentage >= 100) {
    alerts.push({
      type: 'availability',
      priority: 'medium',
      message: 'Add availability so clients can book you.',
      href: '/my-schedule',
    });
  }

  const verificationDetail = {
    overall: profile.verificationStatus?.overall || 'Unverified',
    identityVerified: !!profile.verificationStatus?.identityVerified,
    backgroundCheckPassed: !!profile.verificationStatus?.backgroundCheckPassed,
    skillsVerified: !!profile.verificationStatus?.skillsVerified,
  };

  const payload = {
    onboardingComplete: Boolean(profile.onboardingComplete),
    verificationStatus: verificationDetail,
    profileCompleteness: percentage,
    profileCompletenessDetail: {
      percentage,
      completedSections,
      nextStep,
    },
    lastActiveDate: profile.lastActiveDate || null,
    ratings: {
      average: profile.ratings?.average || 0,
      count: profile.ratings?.count || 0,
    },
    skills: {
      tagCount: skillTags.length,
      topTags: skillTags.slice(0, 6),
    },
    certifications: {
      stats: certStats,
      unverified: unverifiedCerts.length > 0 ? unverifiedCerts : null,
      expiringNext: expiringCandidates[0] || null,
      expiringWithin30Days: expiringCandidates.length,
    },
    references: {
      stats: referenceStats,
      recent: recentReferences.slice(0, 3).map((r) => ({
        name: r.referenceInfo?.name || 'Unknown',
        company: r.referenceInfo?.company || null,
        status: r.status,
        progress: r.progress?.percentageComplete || 0,
      })),
    },
    notifications: {
      unreadCount: unreadNotifications || 0,
      recent: (recentNotifications || []).map((n) => ({
        id: n._id,
        type: n.type,
        title: n.title,
        message: n.message,
        read: n.read,
        priority: n.priority,
        createdAt: n.createdAt,
      })),
    },
    workHistory: {
      count: jobs.length,
      currentRole: currentJob
        ? {
            title: currentJob.title || null,
            company: currentJob.company || null,
          }
        : null,
      totalExperienceMonths: experienceMonthsFromJobs(jobs),
    },
    availability: {
      hasAvailability,
      location: profile.availability?.suburb || null,
      suburb: profile.availability?.suburb || null,
      kmWillingToTravel: profile.availability?.kmWillingToTravel ?? null,
      weeklyHours: Math.round((weeklyMinutes / 60) * 10) / 10,
      slotCount: slots.length,
    },
    expectedHourlyRate: profile.expectedHourlyRate || null,
    timesheets: {
      stats: {
        draft: timesheetStats.draft || 0,
        submitted: timesheetStats.submitted || 0,
        pending_review: timesheetStats.pending_review || 0,
        approved: timesheetStats.approved || 0,
        rejected: timesheetStats.rejected || 0,
      },
      recent: (recentTimesheets || []).map((t) => ({
        id: t._id,
        status: t.status,
        clientName: t.clientName || null,
        clockIn: t.clockIn,
        clockOut: t.clockOut,
        totalHours: t.totalHours,
        totalPay: t.totalPay,
        createdAt: t.createdAt,
      })),
      active: activeTimesheet
        ? {
            id: activeTimesheet._id,
            status: activeTimesheet.status,
            clientName: activeTimesheet.clientName || null,
            clockIn: activeTimesheet.clockIn,
          }
        : null,
      period,
    },
    alerts: alerts.slice(0, 5),
  };

  setOverviewCache(userId, payload);
  req.log?.debug?.('Worker overview dashboard success');
  res.set('Cache-Control', 'private, max-age=30');
  res.set('X-Overview-Cache', 'MISS');
  return res.status(200).json(payload);
});

// Save Profile Step : - 1 
exports.saveProfileStep = asyncHandler(async(req, res) => {
  try {
    // REMOVED: Verbose "started" logging (httpLogger already captures request start)
    const { biography, skillTags, expectedHourlyRate, languages = [], CV } = req.body;
    
    // Validate and transform CV if provided
    let transformedCV = null;
    if (CV) {
      // Handle both old string format (backward compatibility) and new object format
      if (typeof CV === 'string') {
        // Legacy format: just URL string - extract publicId from URL
        const publicIdMatch = CV.match(/\/v\d+\/(.+?)(?:\.[^.]+)?$/);
        const publicId = publicIdMatch ? publicIdMatch[1] : null;
        if (!publicId) {
          throw new Error('Invalid CV URL format. Cannot extract public ID.');
        }
        transformedCV = {
          url: CV,
          publicId: publicId,
          fileName: CV.split('/').pop().split('?')[0] || 'CV.pdf',
          fileType: CV.includes('.pdf') ? 'application/pdf' : 'image/jpeg',
          uploadedAt: new Date()
        };
      } else if (typeof CV === 'object' && CV.url && CV.publicId) {
        // New format: object with required fields
        if (!CV.fileName || !CV.fileType) {
          throw new Error('CV object must include fileName and fileType');
        }
        transformedCV = {
          url: CV.url,
          publicId: CV.publicId,
          fileName: CV.fileName,
          fileType: CV.fileType,
          fileSize: CV.fileSize || null,
          uploadedAt: CV.uploadedAt || new Date()
        };
      } else {
        throw new Error('CV must be a URL string or an object with url, publicId, fileName, and fileType');
      }
    }
    
    const rate = Number(expectedHourlyRate);
    if (!Number.isFinite(rate) || rate < 20 || rate > 100) {
      return res.status(400).json({
        success: false,
        message: 'Expected hourly rate must be between $20 and $100',
      });
    }
    if (!Array.isArray(languages) || languages.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one language is required',
      });
    }

    // No need for transformation if frontend sends correct structure
    const updatedProfile = await saveOnboardingProgress(req.user._id, 1, {
      biography,
      skillTags,
      expectedHourlyRate: rate,
      languages, // Directly use the array
      CV: transformedCV
    });
    
    req.log?.info('Onboarding saveProfileStep success');
    return res.json({
      success: true,
      data: {
        profileCompletion: updatedProfile.profileCompleteness,
        matchabilityScore: updatedProfile.matchIndex?.matchabilityScore ?? 0,
        step: 1,
        nextStep: 2,
        CV: updatedProfile.CV
      }
    });
  } catch (error) {
    req.log?.error('Onboarding saveProfileStep failed', { error: error.message });
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

const ONBOARDING_REQUIRED_MESSAGE = 'Please complete your onboarding before you edit your profile.';

const profileHasCv = (profile) => {
  const cv = profile?.CV;
  return Boolean(cv && typeof cv === 'object' && cv.url && cv.publicId && cv.fileName && cv.fileType);
};

// Update Profile Information (for editing existing profile)
exports.updateProfile = asyncHandler(async(req, res) => {
  try {
    const { firstName, lastName, phone, biography, expectedHourlyRate, skills, languages, profilePicture } = req.body;
    const userId = req.user._id;
    const LANGUAGE_PROFICIENCY = new Set(['basic', 'conversational', 'fluent', 'native']);

    const existingProfile = await WorkerProfile.findOne({ user: userId });
    if (!profileHasCv(existingProfile)) {
      return res.status(400).json({
        success: false,
        code: 'ONBOARDING_REQUIRED',
        message: ONBOARDING_REQUIRED_MESSAGE,
      });
    }

    const userUpdate = {};
    if (firstName !== undefined) userUpdate.firstName = String(firstName).trim();
    if (lastName !== undefined) userUpdate.lastName = String(lastName).trim();
    if (phone !== undefined) {
      const parsedPhone = parsePhoneNumberFromString(String(phone).trim());
      if (!parsedPhone || !parsedPhone.isValid()) {
        return res.status(400).json({
          success: false,
          message: 'Enter a valid phone number for the selected country.',
        });
      }
      userUpdate.phone = parsedPhone.number;
    }
    if (profilePicture !== undefined) userUpdate.profilePicture = profilePicture;
    if (Object.keys(userUpdate).length > 0) {
      await User.findByIdAndUpdate(userId, userUpdate, { new: true, runValidators: true });
    }

    let normalizedLanguages;
    if (languages !== undefined) {
      if (!Array.isArray(languages) || languages.length < 1) {
        return res.status(400).json({
          success: false,
          message: 'Add at least one language',
        });
      }
      if (languages.length > 7) {
        return res.status(400).json({
          success: false,
          message: 'You can add up to 7 languages',
        });
      }

      const seen = new Set();
      normalizedLanguages = [];
      for (const [index, item] of languages.entries()) {
        const languageName = typeof item?.language === 'string'
          ? item.language.trim()
          : String(item?.language?.language || '').trim();
        const proficiency = String(item?.proficiency || '').trim().toLowerCase();

        if (!languageName) {
          return res.status(400).json({
            success: false,
            message: `Language ${index + 1} name is required`,
          });
        }
        if (!LANGUAGE_PROFICIENCY.has(proficiency)) {
          return res.status(400).json({
            success: false,
            message: `Language ${index + 1} proficiency is invalid`,
          });
        }

        const key = languageName.toLowerCase();
        if (seen.has(key)) {
          return res.status(400).json({
            success: false,
            message: 'Duplicate languages are not allowed',
          });
        }
        seen.add(key);
        normalizedLanguages.push({ language: languageName, proficiency });
      }
    }

    const hasProfileUpdate = biography !== undefined
      || expectedHourlyRate !== undefined
      || skills !== undefined
      || languages !== undefined
      || firstName !== undefined
      || lastName !== undefined;
    if (hasProfileUpdate) {
      const workerProfile = existingProfile;
      if (firstName !== undefined) workerProfile.firstName = String(firstName).trim();
      if (lastName !== undefined) workerProfile.lastName = String(lastName).trim();
      if (biography !== undefined) workerProfile.biography = biography;
      if (expectedHourlyRate !== undefined) workerProfile.expectedHourlyRate = Number(expectedHourlyRate) || 0;
      if (skills !== undefined) {
        workerProfile.skillTags = String(skills)
          .split(',')
          .map((skill) => skill.trim())
          .filter(Boolean);
      }
      if (normalizedLanguages !== undefined) {
        workerProfile.languages = normalizedLanguages;
      }
      await workerProfile.save();

      const workerAuditService = require('../services/workerAuditService');
      workerAuditService.logSectionUpdate({
        userId,
        profileId: workerProfile._id,
        section: 'profile',
        description: 'Worker profile updated',
        changes: {
          fields: [
            firstName !== undefined ? 'firstName' : null,
            lastName !== undefined ? 'lastName' : null,
            phone !== undefined ? 'phone' : null,
            biography !== undefined ? 'biography' : null,
            expectedHourlyRate !== undefined ? 'expectedHourlyRate' : null,
            skills !== undefined ? 'skills' : null,
            languages !== undefined ? 'languages' : null,
            profilePicture !== undefined ? 'profilePicture' : null,
          ].filter(Boolean),
        },
      }).catch(() => {});
    }

    invalidateOverviewCache(userId);
    
    return res.json({
      success: true,
      message: 'Profile updated successfully'
    });
  } catch (error) {
    const raw = error?.message || '';
    const needsOnboarding = error?.name === 'ValidationError' && /CV\.(url|publicId|fileName|fileType)/.test(raw);
    return res.status(400).json({
      success: false,
      ...(needsOnboarding ? { code: 'ONBOARDING_REQUIRED' } : {}),
      message: needsOnboarding ? ONBOARDING_REQUIRED_MESSAGE : (raw || 'Could not save your profile. Try again.'),
    });
  }
});


// Save Work History Step: 2
exports.saveWorkHistoryStep = asyncHandler(async(req, res) => {
  try {
    const { workHistory, references } = req.body;
    const hasJobs = workHistory !== undefined;
    const hasReferences = references !== undefined;

    req.log?.debug('Onboarding received work history data', {
      workHistory: workHistory?.length || 0,
      references: references?.length || 0,
      hasJobs,
      hasReferences,
    });

    if (!hasJobs && !hasReferences) {
      return res.status(400).json({
        success: false,
        message: 'Work history or references are required',
      });
    }

    let transformedWorkHistory;
    if (hasJobs) {
      if (!Array.isArray(workHistory) || workHistory.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'At least one work experience is required',
        });
      }
      transformedWorkHistory = workHistory.map((job, index) => {
        if (!job.title || !job.title.trim()) {
          throw new Error(`Job ${index + 1} title is required`);
        }
        if (!job.company || !job.company.trim()) {
          throw new Error(`Job ${index + 1} company is required`);
        }
        if (!job.startDate) {
          throw new Error(`Job ${index + 1} start date is required`);
        }
        return {
          title: job.title.trim(),
          company: job.company.trim(),
          location: job.location ? job.location.trim() : '',
          startDate: new Date(job.startDate),
          endDate: job.endDate ? new Date(job.endDate) : null,
          current: job.current || false,
          description: job.description ? job.description.trim() : '',
        };
      });
    }

    let transformedReferences;
    if (hasReferences) {
      if (!Array.isArray(references) || references.length !== 2) {
        return res.status(400).json({
          success: false,
          message: 'Exactly two references are required',
        });
      }
      for (const [index, ref] of references.entries()) {
        if (!ref.name || !ref.name.trim()) {
          return res.status(400).json({
            success: false,
            message: `Reference ${index + 1} name is required`,
          });
        }
        if (!ref.position || !ref.position.trim()) {
          return res.status(400).json({
            success: false,
            message: `Reference ${index + 1} position is required`,
          });
        }
        if (!ref.phone || !ref.phone.trim()) {
          return res.status(400).json({
            success: false,
            message: `Reference ${index + 1} phone is required`,
          });
        }
        if (!ref.email || !ref.email.trim()) {
          return res.status(400).json({
            success: false,
            message: `Reference ${index + 1} email is required`,
          });
        }
        if (!/\S+@\S+\.\S+/.test(ref.email)) {
          return res.status(400).json({
            success: false,
            message: `Reference ${index + 1} email is invalid`,
          });
        }
      }
      transformedReferences = references.map((ref) => ({
        name: ref.name.trim(),
        company: ref.company ? ref.company.trim() : '',
        phone: ref.phone.trim(),
        email: ref.email.toLowerCase().trim(),
        position: ref.position.trim(),
        verified: false,
      }));
    }

    const payload = {};
    if (hasJobs) payload.workHistory = transformedWorkHistory;
    if (hasReferences) payload.references = transformedReferences;

    const updatedProfile = await saveOnboardingProgress(req.user._id, 2, payload);

    if (hasReferences) {
      // Respond after profile save; sync reference-check docs in the background.
      const { ReferenceCheckManager } = require('../helpers/worker-reference-helper');
      void ReferenceCheckManager.syncReferencesFromProfile(updatedProfile, null)
        .then(() => req.log?.debug('References auto-synced to WorkerReference collection'))
        .catch((error) => req.log?.warn('Failed to auto-sync references:', error.message));
    }

    const nextStep = nextOnboardingStep(updatedProfile.profileCompleteness?.completedSections || {});
    req.log?.info('Onboarding saveWorkHistoryStep success');
    return res.json({
      success: true,
      data: {
        profileCompletion: updatedProfile.profileCompleteness,
        step: hasReferences && !hasJobs ? 3 : 1,
        nextStep,
      },
      message: hasReferences && !hasJobs
        ? 'References saved successfully'
        : 'Work history saved successfully',
    });
  } catch (error) {
    req.log?.error('Onboarding saveWorkHistoryStep failed', { error: error.message });
    return res.status(400).json({
      success: false,
      message: error.message || 'Failed to save work history',
    });
  }
});

// PATCH endpoint for updating work history sections (for dashboard editing).
// Uses a lean projected read + partial updateOne so large embedded cert docs
// are not loaded/rewritten on every section edit.
exports.updateWorkHistorySection = asyncHandler(async(req, res) => {
  const startedAt = Date.now();
  try {
    const userId = req.user._id;
    const section = req.params.section;
    const { data } = req.body;

    if (!section || !['workHistory', 'references', 'CV'].includes(section)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid section. Must be workHistory, references, or CV'
      });
    }

    const profile = await WorkerProfile.findOne({ user: userId })
      .select([
        '_id',
        'user',
        'workHistory',
        'references',
        'CV',
        'expectedHourlyRate',
        'languages',
        'availability',
        'certifications',
        'healthInformation',
        'profileCompleteness',
        'firstName',
        'lastName',
        'biography',
        'skillTags',
      ].join(' '))
      .lean();

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Worker profile not found'
      });
    }

    let auditPayload = null;
    let shouldSyncReferences = false;
    let sectionValue;
    const $set = {
      lastActiveDate: new Date(),
    };

    if (section === 'workHistory') {
      if (!Array.isArray(data) || data.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'At least one work experience is required'
        });
      }

      const transformedWorkHistory = data.map((job, index) => {
        if (!job.title || !job.title.trim()) {
          throw new Error(`Job ${index + 1} title is required`);
        }
        if (!job.company || !job.company.trim()) {
          throw new Error(`Job ${index + 1} company is required`);
        }
        if (!job.startDate) {
          throw new Error(`Job ${index + 1} start date is required`);
        }
        if (!job.current && !job.endDate) {
          throw new Error(`Job ${index + 1} end date is required for past positions`);
        }
        if (job.startDate && job.endDate && !job.current) {
          const start = new Date(job.startDate);
          const end = new Date(job.endDate);
          if (end < start) {
            throw new Error(`Job ${index + 1} end date must be after start date`);
          }
        }
        if (job.current && job.endDate) {
          // keep schema invariant used by document validators
        }

        return {
          title: job.title.trim(),
          company: job.company.trim(),
          location: job.location ? job.location.trim() : '',
          startDate: new Date(job.startDate),
          endDate: job.current ? null : (job.endDate ? new Date(job.endDate) : null),
          current: job.current || false,
          description: job.description ? job.description.trim() : ''
        };
      });

      const beforeCount = profile.workHistory?.length || 0;
      $set.workHistory = transformedWorkHistory;
      sectionValue = transformedWorkHistory;
      auditPayload = {
        description: `Work history updated: ${transformedWorkHistory.length} position(s) (was ${beforeCount})`,
        changes: {
          section: 'workHistory',
          before: { count: beforeCount },
          after: { count: transformedWorkHistory.length },
          timestamp: new Date()
        }
      };
    } else if (section === 'references') {
      if (!Array.isArray(data)) {
        return res.status(400).json({
          success: false,
          message: 'References must be an array'
        });
      }

      const transformedReferences = data.map((ref, index) => {
        if (!ref.name || !ref.name.trim()) {
          throw new Error(`Reference ${index + 1} name is required`);
        }
        if (!ref.position || !ref.position.trim()) {
          throw new Error(`Reference ${index + 1} position is required`);
        }
        if (!ref.phone || !ref.phone.trim()) {
          throw new Error(`Reference ${index + 1} phone is required`);
        }
        if (!ref.email || !ref.email.trim()) {
          throw new Error(`Reference ${index + 1} email is required`);
        }
        if (!/\S+@\S+\.\S+/.test(ref.email)) {
          throw new Error(`Reference ${index + 1} email is invalid`);
        }

        return {
          name: ref.name.trim(),
          company: ref.company ? ref.company.trim() : '',
          phone: ref.phone.trim(),
          email: ref.email.toLowerCase().trim(),
          position: ref.position.trim(),
          verified: ref.verified || false
        };
      });

      const beforeCount = profile.references?.length || 0;
      $set.references = transformedReferences;
      sectionValue = transformedReferences;
      shouldSyncReferences = true;
      auditPayload = {
        description: `References updated: ${transformedReferences.length} reference(s) (was ${beforeCount})`,
        changes: {
          section: 'references',
          before: { count: beforeCount },
          after: { count: transformedReferences.length },
          timestamp: new Date()
        }
      };
    } else if (section === 'CV') {
      let nextCV = profile.CV || null;
      let auditDescription = '';
      if (data === null || data === '') {
        const hadCV = !!profile.CV;
        nextCV = null;
        auditDescription = hadCV ? 'CV removed' : 'CV cleared';
      } else if (typeof data === 'string') {
        const publicIdMatch = data.match(/\/v\d+\/(.+?)(?:\.[^.]+)?$/);
        const publicId = publicIdMatch ? publicIdMatch[1] : null;
        if (!publicId) {
          return res.status(400).json({
            success: false,
            message: 'Invalid CV URL format. Cannot extract public ID.'
          });
        }
        const hadCV = !!profile.CV;
        nextCV = {
          url: data,
          publicId,
          fileName: data.split('/').pop().split('?')[0] || 'CV.pdf',
          fileType: data.includes('.pdf') ? 'application/pdf' : 'image/jpeg',
          uploadedAt: new Date()
        };
        auditDescription = hadCV ? 'CV updated' : 'CV uploaded';
      } else if (typeof data === 'object' && data.url && data.publicId) {
        if (!data.fileName || !data.fileType) {
          return res.status(400).json({
            success: false,
            message: 'CV object must include fileName and fileType'
          });
        }
        const hadCV = !!profile.CV;
        nextCV = {
          url: data.url,
          publicId: data.publicId,
          fileName: data.fileName,
          fileType: data.fileType,
          fileSize: data.fileSize || null,
          uploadedAt: data.uploadedAt || new Date()
        };
        auditDescription = hadCV ? 'CV updated' : 'CV uploaded';
      } else {
        return res.status(400).json({
          success: false,
          message: 'CV must be a URL string, an object with url/publicId/fileName/fileType, or null'
        });
      }

      $set.CV = nextCV;
      sectionValue = nextCV;
      auditPayload = {
        description: auditDescription,
        changes: {
          section: 'CV',
          hadCV: !!nextCV,
          timestamp: new Date()
        }
      };
    }

    const nextProfile = {
      ...profile,
      ...$set,
    };
    const { percentage, completedSections } = await WorkerProfile.calculateProfileCompletenessAsync(nextProfile);
    $set['profileCompleteness.percentage'] = percentage;
    $set['profileCompleteness.completedSections'] = completedSections;

    if (section === 'workHistory') {
      $set.searchText = WorkerProfile.generateSearchText(nextProfile);
    }

    const { buildMatchIndex } = require('../services/worker-profile/matchIndexService');
    $set.matchIndex = await buildMatchIndex(nextProfile);

    await WorkerProfile.updateOne({ _id: profile._id }, { $set });

    const profileCompletion = {
      ...(profile.profileCompleteness || {}),
      percentage,
      completedSections,
    };

    res.json({
      success: true,
      message: `${section} updated successfully`,
      data: {
        profileCompletion,
        [section]: sectionValue
      }
    });

    req.log?.debug('Work history section updated', {
      section,
      durationMs: Date.now() - startedAt,
    });

    setImmediate(() => {
      try {
        if (auditPayload) {
          const workerAuditService = require('../services/workerAuditService');
          workerAuditService.logSectionUpdate({
            userId,
            profileId: profile._id,
            section: section || 'work-history',
            description: auditPayload.description,
            changes: auditPayload.changes || {},
          }).catch((error) => {
            req.log?.warn('Work history audit log failed', { error: error.message, section });
          });
        }

        if (shouldSyncReferences) {
          const { ReferenceCheckManager } = require('../helpers/worker-reference-helper');
          ReferenceCheckManager.syncReferencesFromProfile({
            ...profile,
            references: sectionValue,
            user: profile.user,
          }, null)
            .then(() => {
              req.log?.debug('References auto-synced to WorkerReference collection');
            })
            .catch((error) => {
              req.log?.warn('Failed to auto-sync references:', error.message);
            });
        }
      } catch (error) {
        req.log?.warn('Post-save work history side effects failed', {
          error: error.message,
          section
        });
      }
    });
  } catch (error) {
    req.log?.error('Failed to update work history section', {
      error: error.message,
      section: req.params.section,
      durationMs: Date.now() - startedAt,
    });
    return res.status(400).json({
      success: false,
      message: error.message || 'Failed to update work history section'
    });
  }
});

// Save availability Step :3
exports.saveAvailabilityStep = asyncHandler(async(req, res) => {
  try {
    const { availability } = req.body;
    const { hasOverlappingSlots } = require('../services/worker-profile/matchIndexService');

    // Validate input
    if (!availability || !Array.isArray(availability.customTimeSlots) || availability.customTimeSlots.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one custom time slot is required',
      });
    }
    if (hasOverlappingSlots(availability.customTimeSlots)) {
      return res.status(400).json({
        success: false,
        message: 'Availability time slots cannot overlap on the same day',
      });
    }
    if (typeof availability.kmWillingToTravel !== 'number' || availability.kmWillingToTravel < 1 || availability.kmWillingToTravel > 100) {
      return res.status(400).json({
        success: false,
        message: 'kmWillingToTravel must be a number between 1 and 100',
      });
    }
    if (!availability.suburb || !availability.suburb.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Suburb is required',
      });
    }
    

    // Transform holidaySelections object to array
    const isValidObjectId = (id) => /^[a-fA-F0-9]{24}$/.test(id);

    let holidaySelectionsArr = [];
    if (availability.holidaySelections && typeof availability.holidaySelections === 'object') {
      if (Array.isArray(availability.holidaySelections)) {
        holidaySelectionsArr = availability.holidaySelections
          .filter((h) => h && isValidObjectId(String(h.holidayId)))
          .map((h) => ({
            holidayId: h.holidayId,
            selected: !!h.selected,
            note: h.note || '',
          }));
      } else {
        holidaySelectionsArr = Object.entries(availability.holidaySelections)
          .filter(([holidayId]) => isValidObjectId(holidayId))
          .map(([holidayId, value]) => ({
            holidayId,
            selected: !!value.selected,
            note: value.note || '',
          }));
      }
    }

    const availabilityPayload = {
      customTimeSlots: availability.customTimeSlots,
      kmWillingToTravel: availability.kmWillingToTravel,
      suburb: availability.suburb.trim(),
      holidaySelections: holidaySelectionsArr,
    };
    if (availability.location?.coordinates?.length === 2) {
      availabilityPayload.location = {
        type: 'Point',
        coordinates: availability.location.coordinates,
      };
    }

    const updatedProfile = await saveOnboardingProgress(req.user._id, 3, {
      availability: availabilityPayload,
    });

    return res.json({
      success: true,
      data: {
        profileCompletion: updatedProfile.profileCompleteness,
        step: 3,
        nextStep: 4,
      },
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
});

// FOr saving other certifications
exports.saveOtherCertifications = asyncHandler(async (req, res) => {
  try {
    const userId = req.user._id;
    const { certificationTitle, documents } = req.body;

    // Validate input
    if (!certificationTitle || !certificationTitle.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Certification title is required',
      });
    }
    if (!Array.isArray(documents) || documents.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one document is required',
      });
    }
    // Validate each document
    for (const doc of documents) {
      if (!doc.url || !doc.publicId || !doc.fileName || !doc.fileType) {
        return res.status(400).json({
          success: false,
          message: 'Each document must have url, publicId, fileName, and fileType',
        });
      }
      // File size check (optional, if sent from frontend)
      if (doc.fileSize && doc.fileSize > 5242880) {
        return res.status(400).json({
          success: false,
          message: 'File size cannot exceed 5MB',
        });
      }
    }

    // Find worker profile
    const workerProfile = await WorkerProfile.findOne({ user: userId });
    if (!workerProfile) {
      return res.status(404).json({
        success: false,
        message: 'Worker profile not found',
      });
    }

    // Add new other certification
    workerProfile.otherCertifications.push({
      certificationTitle: certificationTitle.trim(),
      documents,
      verificationStatus: 'Pending', // Set default verification status
    });
    await workerProfile.save();

    return res.json({
      success: true,
      data: workerProfile.otherCertifications,
      message: 'Other certification saved successfully',
    });
  } catch (error) {
    console.error('Error saving other certification:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to save other certification',
    });
  }
});
// Step: 4
exports.saveCertificationStep = asyncHandler(async(req, res) => {
  try {
    const { certifications, residencyStatus } = req.body;
    // Validate input
    if (!Array.isArray(certifications)) {
      return res.status(400).json({ 
        success: false, 
        message: 'Certifications must be an array' 
      });
    }
    if (!residencyStatus) {
      return res.status(400).json({ 
        success: false, 
        message: 'Residency status is required' 
      });
    }
    // Find worker profile
    let workerProfile = await WorkerProfile.findOne({ user: req.user._id });
    if (!workerProfile) {
      return res.status(404).json({ 
        success: false, 
        message: 'Worker profile not found' 
      });
    }
    // BUGFIX 1: Verify all certification types exist before proceeding
    for (const cert of certifications) {
      if (!cert.certificationType) {
        return res.status(400).json({
          success: false,
          message: 'All certifications must have a certificationType'
        });
      }
    }
    // Extract certification type IDs properly
    const certTypeIds = certifications.map(c => {
      if (typeof c.certificationType === 'object' && c.certificationType._id) {
        return c.certificationType._id;
      }
      return c.certificationType;
    });
    // Get all certification types in one query
    const certTypes = await CertificationType.find({
      _id: { $in: certTypeIds }
    });
    if (certTypes.length !== new Set(certTypeIds).size) {
      return res.status(400).json({
        success: false,
        message: 'One or more certification types could not be found'
      });
    }
    const certTypeMap = new Map(certTypes.map(ct => [ct._id.toString(), ct]));
    // Validate each certification
    for (const cert of certifications) {
      const certTypeId = typeof cert.certificationType === 'object' && cert.certificationType._id 
        ? cert.certificationType._id.toString() 
        : cert.certificationType.toString();
      const certType = certTypeMap.get(certTypeId);
      if (!certType) {
        return res.status(400).json({ 
          success: false, 
          message: `Certification type ${certTypeId} not found` 
        });
      }
      // Validate required fields
      for (const field of certType.requiredFields) {
        if (!cert[field]) {
          return res.status(400).json({ 
            success: false, 
            message: `Field ${field} is required for ${certType.name}` 
          });
        }
      }
      // Validate education-specific fields
      if (certType.isEducation) {
        if (!cert.degree || !Array.isArray(cert.degree) || cert.degree.length === 0) {
          return res.status(400).json({
            success: false,
            message: `At least one degree is required for ${certType.name}`
          });
        }
        // Validate that all degrees are non-empty strings
        if (!cert.degree.every(deg => deg && typeof deg === 'string' && deg.trim().length > 0)) {
          return res.status(400).json({
            success: false,
            message: `All degrees must be valid non-empty strings for ${certType.name}`
          });
        }
      }
    }
    const mappedCertifications = certifications.map(c => ({
      certificationType: c.certificationType._id || c.certificationType,
      number: c.number,
      issuer: c.issuer,
      state: c.state,
      country: c.country,
      issuedDate: c.issuedDate,
      expiryDate: c.expiryDate,
      degree: c.degree,
      subclass: c.subclass,
      visaConditions: c.visaConditions,
      workRights: c.workRights,
      licenseNo: c.licenseNo,
      workerScreeningId: c.workerScreeningId,
      dateOfCompletion: c.dateOfCompletion,
      policeRefNo: c.policeRefNo,
      insuranceType: c.insuranceType,
      documents: c.documents || [],
      verificationStatus: 'Pending'
    }));

    // Onboarding wizard: slim save + completeness payload only (no full profile JSON).
    if (req.query.onboarding === 'true') {
      const existing = Array.isArray(workerProfile.certifications)
        ? workerProfile.certifications
        : [];
      const incomingTypes = new Set(
        mappedCertifications.map((c) => String(c.certificationType)),
      );
      const kept = existing.filter((c) => {
        const typeId = c.certificationType?._id || c.certificationType;
        return !incomingTypes.has(String(typeId));
      });
      const updatedProfile = await saveOnboardingProgress(
        req.user._id,
        4,
        {
          certifications: [...kept, ...mappedCertifications],
          residencyStatus,
        },
      );
      return res.json({
        success: true,
        data: {
          profileCompletion: updatedProfile.profileCompleteness,
          matchabilityScore: updatedProfile.matchIndex?.matchabilityScore ?? 0,
          step: 4,
          nextStep: 5,
        },
      });
    }

    // Process and save certifications (dashboard / non-wizard)
    workerProfile.residencyStatus = residencyStatus;
    const incomingTypes = mappedCertifications.map((c) => String(c.certificationType));
    workerProfile.certifications = workerProfile.certifications.filter((c) => {
      const existingCertTypeId = typeof c.certificationType === 'object' && c.certificationType._id
        ? c.certificationType._id.toString()
        : c.certificationType.toString();
      return !incomingTypes.includes(existingCertTypeId);
    });
    workerProfile.certifications.push(...mappedCertifications);

    // Document.save runs mandatory-cert pre-save + match index rebuild
    await workerProfile.save();
    return res.json({ success: true, data: workerProfile });
  } catch (error) {
    console.error('Error saving certifications:', error);
    return res.status(400).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// Get a specific certification by certificationType id for the authenticated user
exports.getCertificationByType = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { typeId } = req.params;

  if (!typeId) {
    return res.status(400).json({ success: false, message: 'certification type id is required' });
  }

  // Fast path: aggregate to project only the requested certification and lookup type meta
  const results = await WorkerProfile.aggregate([
    { $match: { user: new mongoose.Types.ObjectId(userId) } },
    { $project: {
        certifications: {
          $filter: {
            input: '$certifications',
            as: 'c',
            cond: { $eq: ['$$c.certificationType', new mongoose.Types.ObjectId(typeId)] }
          }
        }
      }
    },
    { $unwind: '$certifications' },
    { $lookup: {
        from: 'certificationtypes',
        localField: 'certifications.certificationType',
        foreignField: '_id',
        as: 'type'
      }
    },
    { $unwind: '$type' },
    { $project: {
        _id: 0,
        certification: '$certifications',
        type: {
          _id: '$type._id',
          name: '$type.name',
          requiredFields: '$type.requiredFields',
          documentRequired: '$type.documentRequired',
          isEducation: '$type.isEducation',
          educationSetting: '$type.educationSetting',
          isVisa: '$type.isVisa',
          visaSettings: '$type.visaSettings',
          isCitizenshipProof: '$type.isCitizenshipProof',
          acceptableFor: '$type.acceptableFor',
          description: '$type.description',
          instructions: '$type.instructions'
        }
      }
    }
  ]);

  if (!results.length) {
    return res.status(404).json({ success: false, message: 'Certification not found for given type' });
  }

  const data = results[0].certification;
  // attach lightweight type meta for parity with populate
  data.certificationType = results[0].type;
  return res.json({ success: true, data });
});

// Update a specific certification by certificationType id for the authenticated user
exports.updateCertificationByType = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { typeId } = req.params;
  const update = req.body || {};

  if (!typeId) {
    return res.status(400).json({ success: false, message: 'certification type id is required' });
  }

  // Ensure certification type exists
  const certType = await CertificationType.findById(typeId).lean();
  if (!certType) {
    return res.status(400).json({ success: false, message: 'Invalid certification type' });
  }
  // Normalize multi-value fields like degree/insuranceType
  const normalized = { ...update };
  if (normalized.degree && !Array.isArray(normalized.degree)) {
    normalized.degree = [normalized.degree].filter(Boolean);
  }
  if (normalized.insuranceType && !Array.isArray(normalized.insuranceType)) {
    normalized.insuranceType = [normalized.insuranceType].filter(Boolean);
  }

  // Optionally coerce dates
  const maybeDate = (v) => (v ? new Date(v) : v);
  if (normalized.issuedDate) normalized.issuedDate = maybeDate(normalized.issuedDate);
  if (normalized.expiryDate) normalized.expiryDate = maybeDate(normalized.expiryDate);
  if (normalized.dateOfCompletion) normalized.dateOfCompletion = maybeDate(normalized.dateOfCompletion);

  // Build atomic update using positional filtered array update
  const updatableFields = [
    'number', 'issuer', 'state', 'country', 'issuedDate', 'expiryDate', 'degree', 'subclass', 'visaConditions',
    'workRights', 'licenseNo', 'workerScreeningId', 'dateOfCompletion', 'policeRefNo', 'insuranceType', 'documents'
  ];
  const setObj = {};
  for (const key of updatableFields) {
    if (normalized[key] !== undefined) {
      setObj[`certifications.$[c].${key}`] = normalized[key];
    }
  }
  // Reset verification fields
  setObj['certifications.$[c].verificationStatus'] = 'Pending';
  setObj['certifications.$[c].verifiedBy'] = undefined;
  setObj['certifications.$[c].verificationDate'] = undefined;
  setObj['certifications.$[c].rejectionReason'] = undefined;

  const updateRes = await WorkerProfile.updateOne(
    { user: new mongoose.Types.ObjectId(userId) },
    { $set: setObj },
    { arrayFilters: [{ 'c.certificationType': new mongoose.Types.ObjectId(typeId) }], runValidators: true }
  );

  if (updateRes.matchedCount === 0) {
    return res.status(404).json({ success: false, message: 'Certification not found for given type' });
  }

  // Return only the updated certification via aggregation (fast and minimal)
  const results = await WorkerProfile.aggregate([
    { $match: { user: new mongoose.Types.ObjectId(userId) } },
    { $project: {
        certifications: {
          $filter: {
            input: '$certifications',
            as: 'c',
            cond: { $eq: ['$$c.certificationType', new mongoose.Types.ObjectId(typeId)] }
          }
        }
      }
    },
    { $unwind: '$certifications' },
    { $lookup: {
        from: 'certificationtypes',
        localField: 'certifications.certificationType',
        foreignField: '_id',
        as: 'type'
      }
    },
    { $unwind: '$type' },
    { $project: {
        _id: 0,
        certification: '$certifications',
        type: {
          _id: '$type._id',
          name: '$type.name',
          requiredFields: '$type.requiredFields',
          documentRequired: '$type.documentRequired',
          isEducation: '$type.isEducation',
          educationSetting: '$type.educationSetting',
          isVisa: '$type.isVisa',
          visaSettings: '$type.visaSettings',
          isCitizenshipProof: '$type.isCitizenshipProof',
          acceptableFor: '$type.acceptableFor',
          description: '$type.description',
          instructions: '$type.instructions'
        }
      }
    }
  ]);

  const data = results.length ? results[0].certification : null;
  if (!data) {
    return res.status(404).json({ success: false, message: 'Certification not found after update' });
  }
  data.certificationType = results[0].type;
  return res.json({ success: true, data });
});

// Delete a single document from a specific certification (by type) for the authenticated user
exports.deleteCertificationDocumentByType = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { typeId, publicId } = req.params;

  if (!typeId || !publicId) {
    return res.status(400).json({ success: false, message: 'typeId and publicId are required' });
  }

  const profile = await WorkerProfile.findOne({ user: userId });
  if (!profile) {
    return res.status(404).json({ success: false, message: 'Worker profile not found' });
  }

  const certIndex = profile.certifications.findIndex(c => c.certificationType && c.certificationType.toString() === typeId);
  if (certIndex === -1) {
    return res.status(404).json({ success: false, message: 'Certification not found for given type' });
  }

  const cert = profile.certifications[certIndex];
  const existingDocs = Array.isArray(cert.documents) ? cert.documents : [];
  const docIndex = existingDocs.findIndex(d => d && (d.publicId === publicId));
  if (docIndex === -1) {
    return res.status(404).json({ success: false, message: 'Document not found on certification' });
  }

  // Attempt to delete from Cloudinary first with small retry; proceed even if it fails
  const docObj = existingDocs[docIndex] || {};
  const deriveResourceType = () => {
    // Prefer URL-based detection as it encodes the actual Cloudinary resource_type used
    const fromUrl = getResourceTypeFromUrl?.(docObj.url);
    if (fromUrl) return fromUrl;
    const fileType = docObj.fileType || docObj.mimetype;
    if (typeof fileType === 'string') {
      if (fileType.startsWith('image/')) return 'image';
      if (fileType.startsWith('video/')) return 'video';
      return 'raw';
    }
    return 'image';
  };
  const resourceType = deriveResourceType();
  let cloudinary = { success: false };
  const attempts = 3;
  for (let i = 0; i < attempts; i++) {
    try {
      cloudinary = await deleteResource(publicId, { resource_type: resourceType });
      break;
    } catch (err) {
      if (i === attempts - 1) break;
      await new Promise(r => setTimeout(r, 250 * Math.pow(2, i)));
    }
  }

  // Remove from DB
  cert.documents = existingDocs.filter(d => d && d.publicId !== publicId);
  await profile.save();

  // Return updated certification populated for client cache sync
  const refreshed = await WorkerProfile.findOne({ user: userId })
    .populate('certifications.certificationType', 'name requiredFields documentRequired isEducation educationSetting isVisa visaSettings isCitizenshipProof acceptableFor description instructions');
  const updatedCert = refreshed.certifications.find(c => c.certificationType && c.certificationType._id && c.certificationType._id.toString() === typeId);
  return res.json({ success: true, data: updatedCert, cloudinary, message: 'Document removed from certification' });
});

// Get a specific other certification by its _id
exports.getOtherCertificationById = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ success: false, message: 'Invalid certification id' });
  }

  // Projection keeps the wire small — no full profile hydrate.
  const profile = await WorkerProfile.findOne(
    { user: userId, 'otherCertifications._id': id },
    { 'otherCertifications.$': 1 },
  ).lean();

  const cert = profile?.otherCertifications?.[0];
  if (!cert) return res.status(404).json({ success: false, message: 'Other certification not found' });
  return res.json({ success: true, data: cert });
});

// Update a specific other certification by its _id
exports.updateOtherCertificationById = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { id } = req.params;
  const { certificationTitle, documents } = req.body;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ success: false, message: 'Invalid certification id' });
  }

  const title = typeof certificationTitle === 'string' ? certificationTitle.trim() : undefined;
  if (title === '') {
    return res.status(400).json({ success: false, message: 'Certification title is required' });
  }
  if (documents !== undefined && (!Array.isArray(documents) || documents.length === 0)) {
    return res.status(400).json({ success: false, message: 'At least one document is required' });
  }

  // Light read for existence + duplicate title (avoids full document save middleware).
  const existing = await WorkerProfile.findOne(
    { user: userId },
    { otherCertifications: 1 },
  ).lean();
  if (!existing) return res.status(404).json({ success: false, message: 'Worker profile not found' });

  const cert = (existing.otherCertifications || []).find((item) => String(item._id) === String(id));
  if (!cert) return res.status(404).json({ success: false, message: 'Other certification not found' });

  if (title) {
    const duplicate = (existing.otherCertifications || []).some(
      (item) => String(item._id) !== String(id)
        && (item.certificationTitle || '').trim().toLowerCase() === title.toLowerCase(),
    );
    if (duplicate) {
      return res.status(400).json({ success: false, message: `Duplicate other certification title: ${title}` });
    }
  }

  const $set = {
    lastActiveDate: new Date(),
    'otherCertifications.$.verificationStatus': 'Pending',
  };
  if (title !== undefined) $set['otherCertifications.$.certificationTitle'] = title;
  if (Array.isArray(documents)) $set['otherCertifications.$.documents'] = documents;

  // updateOne skips document save + findOneAndUpdate middleware (full-doc load).
  const result = await WorkerProfile.updateOne(
    { user: userId, 'otherCertifications._id': id },
    {
      $set,
      $unset: {
        'otherCertifications.$.verifiedBy': '',
        'otherCertifications.$.verificationDate': '',
        'otherCertifications.$.rejectionReason': '',
      },
    },
    { runValidators: true },
  );
  if (!result.matchedCount) {
    return res.status(404).json({ success: false, message: 'Other certification not found' });
  }

  const refreshed = await WorkerProfile.findOne(
    { user: userId, 'otherCertifications._id': id },
    { 'otherCertifications.$': 1 },
  ).lean();
  const next = refreshed?.otherCertifications?.[0] || {
    ...cert,
    ...(title !== undefined ? { certificationTitle: title } : {}),
    ...(Array.isArray(documents) ? { documents } : {}),
    verificationStatus: 'Pending',
    verifiedBy: undefined,
    verificationDate: undefined,
    rejectionReason: undefined,
  };
  invalidateOverviewCache(userId);
  return res.json({ success: true, data: next });
});

// Create a new other certification
// Uses $push + lean reads so we do not run the full WorkerProfile.save() middleware stack
// (name sync, searchText, completeness, residency cert validation) for a small array append.
exports.createOtherCertification = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { certificationTitle, documents } = req.body;
  if (!certificationTitle || !certificationTitle.trim()) {
    return res.status(400).json({ success: false, message: 'Certification title is required' });
  }
  if (!Array.isArray(documents) || documents.length === 0) {
    return res.status(400).json({ success: false, message: 'At least one document is required' });
  }

  const title = certificationTitle.trim();
  const existing = await WorkerProfile.findOne(
    { user: userId },
    { otherCertifications: 1 },
  ).lean();
  if (!existing) return res.status(404).json({ success: false, message: 'Worker profile not found' });

  const duplicate = (existing.otherCertifications || []).some(
    (item) => (item.certificationTitle || '').trim().toLowerCase() === title.toLowerCase(),
  );
  if (duplicate) {
    return res.status(400).json({ success: false, message: `Duplicate other certification title: ${title}` });
  }

  const created = {
    _id: new mongoose.Types.ObjectId(),
    certificationTitle: title,
    documents,
    verificationStatus: 'Pending',
  };

  const result = await WorkerProfile.updateOne(
    { user: userId },
    {
      $push: { otherCertifications: created },
      $set: { lastActiveDate: new Date() },
    },
    { runValidators: true },
  );

  if (!result.matchedCount) {
    return res.status(404).json({ success: false, message: 'Worker profile not found' });
  }

  invalidateOverviewCache(userId);
  return res.status(201).json({ success: true, data: created });
});

// Delete an other certification by its _id
exports.deleteOtherCertificationById = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ success: false, message: 'Invalid certification id' });
  }

  const existing = await WorkerProfile.findOne(
    { user: userId, 'otherCertifications._id': id },
    { 'otherCertifications.$': 1 },
  ).lean();
  const cert = existing?.otherCertifications?.[0];
  if (!cert) return res.status(404).json({ success: false, message: 'Other certification not found' });

  if (cert.verificationStatus === 'Verified') {
    return res.status(400).json({ success: false, message: 'Verified certifications cannot be deleted' });
  }

  await WorkerProfile.updateOne(
    { user: userId },
    {
      $pull: { otherCertifications: { _id: id } },
      $set: { lastActiveDate: new Date() },
    },
  );

  // Cloudinary cleanup off the critical response path would be nicer, but keep await
  // parallel so clients still see a consistent delete without serial round-trips.
  const docs = Array.isArray(cert.documents) ? cert.documents : [];
  await Promise.all(docs.map(async (doc) => {
    if (!doc?.publicId) return;
    try {
      const resource_type = getResourceTypeFromUrl(doc.url || '');
      await deleteResource(doc.publicId, { resource_type });
    } catch (_) {
      // swallow per-file errors
    }
  }));

  invalidateOverviewCache(userId);
  return res.json({ success: true, message: 'Other certification and documents deleted' });
});

//  for the healthInformation step  Sterp :5

exports.postHealthInfo = asyncHandler(async(req, res) => {
  try {
    const { normalizeHealthInformation } = require('../services/worker-profile/matchIndexService');
    const healthData = normalizeHealthInformation(req.body.healthInformation || req.body);
    
    // Validate required fields
    const requiredFields = [
      'hasWorkersCompensation',
      'hasMedicalConditions',
      'covidVaccinated',
      'fluVaccinated',
      'hasHealthClearance',
      'canLiftPatients',

      'requiresSpecialAccommodation',

    ];

    // Check all required fields are present
    for (const field of requiredFields) {
      if (healthData[field] === null || healthData[field] === undefined) {
        return res.status(400).json({
          success: false,
          message: `${field} is required`
        });
      }
    }

    // Conditional validation
    if (healthData.hasWorkersCompensation === true && 
        (!healthData.workersCompensationDetails || 
         !healthData.workersCompensationDetails.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Workers compensation details are required when hasWorkersCompensation is true'
      });
    }

    if (healthData.hasMedicalConditions === true && 
        (!healthData.medicalConditionsDescription || 
         !healthData.medicalConditionsDescription.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Please describe your medical conditions'
      });
    }

    if (healthData.requiresSpecialAccommodation === true && 
        (!healthData.conditionsAffectingWork || 
         !healthData.conditionsAffectingWork.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Please describe the accommodations needed'
      });
    }



    if (healthData.hasHealthClearance === true && !healthData.healthClearanceDate) {
      return res.status(400).json({
        success: false,
        message: 'Please provide the clearance date'
      });
    }

    const updatedProfile = await saveOnboardingProgress(req.user._id, 5, {
      healthInformation: healthData
    });

    return res.json({
      success: true,
      data: {
        profileCompletion: updatedProfile.profileCompleteness,
        step: 5,
        complete:true
      }
    });
  } catch (error) {
    console.error('Error saving health information:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Internal server error'
    });
  }
});



// Implement the missing controllers from onboardingRoutes.js
exports.completeOnboarding = asyncHandler(async(req, res) => {
  try {
    const userId = req.user._id;
    const profile = await WorkerProfile.findOne({ user: userId });
    
    if (!profile) {
      return res.status(404).json({ 
        success: false,
        message: 'Worker profile not found' 
      });
    }

    // Re-validate all sections server-side (do not trust FE / stale percentage)
    const fresh = await WorkerProfile.calculateProfileCompletenessAsync(profile);
    profile.profileCompleteness.percentage = fresh.percentage;
    profile.profileCompleteness.completedSections = fresh.completedSections;

    if (fresh.percentage < 100) {
      const missing = Object.entries(fresh.completedSections)
        .filter(([, done]) => !done)
        .map(([key]) => key);
      return res.status(400).json({
        success: false,
        message: 'Profile is not complete yet. Please finish all required sections.',
        data: { missingSections: missing, profileCompletion: fresh },
      });
    }
    
    profile.onboardingComplete = true;
    await profile.save();

    // Keep User.onboardingStep in sync with profile completion (legacy coarse tracker).
    await User.findByIdAndUpdate(userId, { onboardingStep: 'complete' });

    // Drop warm overview so the dashboard cannot keep serving pre-complete KPIs.
    invalidateOverviewCache(userId);

    const workerAuditService = require('../services/workerAuditService');
    workerAuditService.logOnboardingComplete({
      userId,
      profileId: profile._id,
      completeness: profile.profileCompleteness?.percentage ?? 100,
      matchabilityScore: profile.matchIndex?.matchabilityScore,
    }).catch(() => {});
    
    return res.json({
      success: true,
      message: 'Onboarding completed successfully',
      data: {
        profileCompletion: profile.profileCompleteness,
        matchabilityScore: profile.matchIndex?.matchabilityScore ?? 0,
      }
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

exports.resumeOnboarding = asyncHandler(async(req, res) => {
  try {
    const userId = req.user._id;
    // Exclude heavy derived/search fields; lean + targeted populate keep this path fast.
    const profile = await WorkerProfile.findOne({ user: userId })
      .select('-__v -searchText')
      .populate({
        path: 'certifications.certificationType',
        select: 'name',
        options: { lean: true },
      })
      .lean();

    if (!profile) {
      return res.status(200).json({
        success: true,
        data: null,
        isNewUser: true,
      });
    }

    await applyFreshCompleteness(profile);
    const nextStep = determineNextStep(profile);

    return res.json({
      success: true,
      data: {
        profile,
        profileCompletion: profile.profileCompleteness,
        currentStep: nextStep.current,
        nextStep: nextStep.next
      }
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

// Helper function to determine current and next steps
function determineNextStep(profile) {
  const completedSections = profile.profileCompleteness?.completedSections || {};

  for (let index = 0; index < NEXT_STEP_ORDER.length; index += 1) {
    const [section, step] = NEXT_STEP_ORDER[index];
    if (!completedSections[section]) {
      const following = NEXT_STEP_ORDER.slice(index + 1).find(([, next]) => next !== step);
      return { current: step, next: following ? following[1] : null };
    }
  }

  return { current: 5, next: null };
}

const applyFreshCompleteness = async (profile) => {
  if (!profile) return profile;
  const fresh = await WorkerProfile.calculateProfileCompletenessAsync(profile);
  const stored = profile.profileCompleteness || {};

  // Never persist a certifications downgrade caused by a partial projection
  // (e.g. overview select missing residencyStatus → hasMandatoryCertifications false).
  const storedCerts = stored.completedSections?.certifications === true;
  const freshCerts = fresh.completedSections?.certifications === true;
  if (storedCerts && !freshCerts && !profile.residencyStatus) {
    fresh.completedSections.certifications = true;
    fresh.percentage = Math.round(
      (Object.values(fresh.completedSections).filter(Boolean).length / 6) * 100,
    );
  }

  const changed = stored.percentage !== fresh.percentage
    || JSON.stringify(stored.completedSections || {}) !== JSON.stringify(fresh.completedSections);
  profile.profileCompleteness = {
    ...stored,
    percentage: fresh.percentage,
    completedSections: fresh.completedSections,
  };
  if (changed && profile._id) {
    await WorkerProfile.updateOne(
      { _id: profile._id },
      {
        $set: {
          'profileCompleteness.percentage': fresh.percentage,
          'profileCompleteness.completedSections': fresh.completedSections,
        },
      },
    );
  }
  return profile;
};


// Admin verification for other certifications
exports.verifyOtherCertification = asyncHandler(async (req, res) => {
  try {
    const { workerId, certificationIndex, verificationStatus, rejectionReason } = req.body;
    const adminId = req.user._id;

    // Validate input
    if (!workerId) {
      return res.status(400).json({
        success: false,
        message: 'Worker ID is required'
      });
    }

    if (!certificationIndex && certificationIndex !== 0) {
      return res.status(400).json({
        success: false,
        message: 'Certification index is required'
      });
    }

    if (!verificationStatus || !['Pending', 'Verified', 'Rejected', 'Expiring Soon', 'Expired'].includes(verificationStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Valid verification status is required'
      });
    }

    // Find worker profile
    const workerProfile = await WorkerProfile.findOne({ user: workerId });
    if (!workerProfile) {
      return res.status(404).json({
        success: false,
        message: 'Worker profile not found'
      });
    }

    // Check if certification index is valid
    if (certificationIndex < 0 || certificationIndex >= workerProfile.otherCertifications.length) {
      return res.status(400).json({
        success: false,
        message: 'Invalid certification index'
      });
    }

    // Update verification status
    const certification = workerProfile.otherCertifications[certificationIndex];
    certification.verificationStatus = verificationStatus;
    certification.verifiedBy = adminId;
    certification.verificationDate = new Date();
    
    if (verificationStatus === 'Rejected' && rejectionReason) {
      certification.rejectionReason = rejectionReason;
    } else if (verificationStatus !== 'Rejected') {
      certification.rejectionReason = undefined;
    }

    await workerProfile.save();

    return res.json({
      success: true,
      data: certification,
      message: `Other certification ${verificationStatus.toLowerCase()} successfully`
    });
  } catch (error) {
    console.error('Error verifying other certification:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to verify other certification'
    });
  }
});

// Get all other certifications for admin review
exports.getAllOtherCertifications = asyncHandler(async (req, res) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    
    // Build query
    let query = {};
    if (status && ['Pending', 'Verified', 'Rejected', 'Expiring Soon', 'Expired'].includes(status)) {
      query['otherCertifications.verificationStatus'] = status;
    }

    const skip = (page - 1) * limit;
    
    // Find profiles with other certifications
    const profiles = await WorkerProfile.find(query)
      .populate('user', 'firstName lastName email')
      .populate('otherCertifications.verifiedBy', 'firstName lastName')
      .skip(skip)
      .limit(parseInt(limit))
      .select('user otherCertifications');

    // Transform data to flatten other certifications
    const certifications = [];
    profiles.forEach(profile => {
      profile.otherCertifications.forEach((cert, index) => {
        certifications.push({
          workerId: profile.user._id,
          workerName: `${profile.user.firstName} ${profile.user.lastName}`,
          workerEmail: profile.user.email,
          certificationIndex: index,
          certificationTitle: cert.certificationTitle,
          documents: cert.documents,
          verificationStatus: cert.verificationStatus,
          verifiedBy: cert.verifiedBy,
          verificationDate: cert.verificationDate,
          rejectionReason: cert.rejectionReason
        });
      });
    });

    // Filter by status if provided
    const filteredCertifications = status 
      ? certifications.filter(cert => cert.verificationStatus === status)
      : certifications;

    return res.json({
      success: true,
      data: {
        certifications: filteredCertifications,
        total: filteredCertifications.length,
        page: parseInt(page),
        limit: parseInt(limit)
      }
    });
  } catch (error) {
    console.error('Error fetching other certifications:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch other certifications'
    });
  }
});

exports.discardReplacedCv = asyncHandler(async (req, res) => {
  const { publicId, url } = req.body || {};
  if (!publicId || typeof publicId !== 'string' || publicId.length > 240 || publicId.includes('..')) {
    return res.status(400).json({ success: false, message: 'A valid file id is required.' });
  }

  const userId = String(req.user._id);
  const ownedPrefix = `SAAS(Support Worker)/${userId}/`;
  const profile = await WorkerProfile.findOne({ user: req.user._id }).select('CV');
  const savedId = profile?.CV?.publicId;
  const ownsSavedFile = Boolean(savedId && savedId === publicId);
  const ownsUpload = publicId.startsWith(ownedPrefix);
  if (!ownsSavedFile && !ownsUpload) {
    return res.status(403).json({ success: false, message: 'That file is not on your profile.' });
  }

  const assetUrl = typeof url === 'string' && url ? url : profile?.CV?.url;
  await deleteOwnedAsset(publicId, assetUrl);
  return res.json({ success: true });
});

exports.deleteImageFromCloudinary = asyncHandler(async (req, res) => {
  const { publicId } = req.body;

  if (!publicId) {
    return res.status(400).json({ error: 'publicId is required' });
  }

  // Determine resource type from publicId extension
  let resourceType = 'image';
  const ext = publicId.split('.').pop().toLowerCase();
  if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt', 'json', 'xml'].includes(ext)) {
    resourceType = 'raw';
  } else if (['mp4', 'mov', 'avi', 'mkv', 'webm', 'flv', '3gp'].includes(ext)) {
    resourceType = 'video';
  }

  try {
    const result = await deleteResource(publicId, { resource_type: resourceType });
    if (result.success) {
      res.status(200).json({ message: 'File deleted successfully from Cloudinary', result });
    } else {
      res.status(500).json({ error: result.error || 'Failed to delete file from Cloudinary', result });
    }
  } catch (error) {
    console.error('Cloudinary delete error:', error);
    res.status(500).json({ error: 'Failed to delete file from Cloudinary' });
  }
});




