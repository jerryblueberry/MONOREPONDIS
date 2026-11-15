/**
 * Worker / onboarding audit — mirrors clientAuditService.
 * Never throws into the request path; failures are logged only.
 */

const AuditLog = require('../models/AuditLog/audit-log-model');
const { logger } = require('../config/logger');

const STEP_LABELS = {
  1: 'Profile',
  2: 'Work history',
  3: 'Availability',
  4: 'Certifications',
  5: 'Health information',
};

const safeCreate = async (payload) => {
  try {
    return await AuditLog.create(payload);
  } catch (error) {
    logger.error('Worker audit log failed', {
      error: error.message,
      entityType: payload?.entityType,
      action: payload?.action,
      subjectUserId: payload?.subjectUserId,
    });
    return null;
  }
};

/**
 * Log a successful onboarding step save (steps 1–5).
 */
exports.logOnboardingStep = async ({
  userId,
  profileId,
  step,
  completeness = null,
  meta = {},
}) => {
  const label = STEP_LABELS[step] || `Step ${step}`;
  return safeCreate({
    entityType: 'WorkerProfile',
    entityId: profileId,
    subjectUserId: userId,
    action: 'updated',
    description: `Onboarding: ${label} saved`,
    changes: {
      source: 'onboarding',
      step,
      section: label,
      completeness,
      ...meta,
      timestamp: new Date(),
    },
    createdBy: userId,
  });
};

/**
 * Log onboarding marked complete.
 */
exports.logOnboardingComplete = async ({ userId, profileId, completeness = 100 }) => {
  return safeCreate({
    entityType: 'WorkerProfile',
    entityId: profileId,
    subjectUserId: userId,
    action: 'submitted',
    description: `Onboarding completed (${completeness}% profile)`,
    changes: {
      source: 'onboarding',
      action: 'onboarding_complete',
      completeness,
      timestamp: new Date(),
    },
    createdBy: userId,
  });
};

/**
 * Log post-onboarding profile / section edits (dashboard).
 */
exports.logSectionUpdate = async ({
  userId,
  profileId,
  section,
  action = 'updated',
  description = null,
  changes = {},
  actorId = null,
}) => {
  return safeCreate({
    entityType: 'WorkerProfile',
    entityId: profileId,
    subjectUserId: userId,
    action,
    description: description || `Worker ${section} ${action}`,
    changes: {
      source: 'profile',
      section,
      ...changes,
      timestamp: new Date(),
    },
    createdBy: actorId || userId,
  });
};

/**
 * Log admin account flag changes (active / locked / verified).
 */
exports.logAccountChange = async ({
  subjectUserId,
  actorId,
  updates = {},
  previous = {},
}) => {
  const fields = Object.keys(updates);
  return safeCreate({
    entityType: 'User',
    entityId: subjectUserId,
    subjectUserId,
    action: 'status_changed',
    description: `Account updated: ${fields.join(', ')}`,
    changes: {
      source: 'admin_account',
      before: previous,
      after: updates,
      timestamp: new Date(),
    },
    createdBy: actorId,
  });
};

/**
 * Log certification verification / expiry status changes (admin or system).
 */
exports.logCertStatusChange = async ({
  userId,
  profileId,
  certId,
  fromStatus,
  toStatus,
  actorId = null,
  meta = {},
}) => {
  return safeCreate({
    entityType: 'WorkerProfile',
    entityId: profileId,
    subjectUserId: userId,
    action: 'status_changed',
    description: `Certification ${certId}: ${fromStatus} → ${toStatus}`,
    changes: {
      source: 'certification',
      certId,
      fromStatus,
      toStatus,
      ...meta,
      timestamp: new Date(),
    },
    createdBy: actorId || userId,
  });
};

/**
 * Log match invite / shortlist actions from client talent pool.
 */
exports.logMatchInvite = async ({
  clientUserId,
  workerProfileId,
  workerUserId = null,
  jobId = null,
  action = 'invited',
  meta = {},
}) => {
  return safeCreate({
    entityType: 'WorkerProfile',
    entityId: workerProfileId,
    subjectUserId: workerUserId,
    action: action === 'invited' ? 'submitted' : 'updated',
    description: `Match ${action}${jobId ? ` for job ${jobId}` : ''}`,
    changes: {
      source: 'matching',
      clientUserId,
      jobId,
      action,
      ...meta,
      timestamp: new Date(),
    },
    createdBy: clientUserId,
  });
};

/**
 * Paginated activity for a user (onboarding + profile + account events).
 */
exports.getActivityForUser = async (userId, options = {}) => {
  const page = Math.max(1, parseInt(options.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(options.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {
    $or: [
      { subjectUserId: userId },
      { entityType: 'User', entityId: userId },
      { createdBy: userId, entityType: 'WorkerProfile' },
      { createdBy: userId, entityType: 'ClientProfile' },
    ],
  };

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('createdBy', 'firstName lastName email')
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return {
    activities: logs.map((row) => ({
      id: String(row._id),
      entityType: row.entityType,
      entityId: String(row.entityId),
      action: row.action,
      description: row.description || '',
      changes: row.changes || null,
      createdAt: row.createdAt,
      actor: row.createdBy
        ? {
          id: String(row.createdBy._id),
          name: [row.createdBy.firstName, row.createdBy.lastName].filter(Boolean).join(' ') || null,
          email: row.createdBy.email || null,
        }
        : null,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

exports.STEP_LABELS = STEP_LABELS;
