/**
 * Document expiry orchestrator — status recalc, idempotent events, outbox, eligibility.
 * Extends (does not replace) certificate cron behaviour.
 */
const crypto = require('crypto');
const WorkerProfile = require('../models/worker-profile-model');
const CertificationType = require('../models/certification-type-model');
const User = require('../models/user-model');
const CronLock = require('../models/Platform/cron-lock-model');
const DocumentExpiryEvent = require('../models/Platform/document-expiry-event-model');
const {
  calculateExpiryStatus,
  applyExpiryToCert,
  ensureDocumentKey,
  certStableId,
  isSuperseded,
  hasVerifiedReplacement,
  normalizeThresholds,
} = require('./documentExpiryService');
const {
  EVENT_TYPES,
  CHANNELS,
  EXPIRY_STATUS,
  DEFAULT_TIMEZONE,
  VERIFICATION_STATUS,
} = require('../constants/documentExpiry');
const {
  enqueueEmailDelivery,
  enqueueInAppFromEvent,
} = require('./notificationOutboxService');
const { workerPreferenceAllows, mergeWorkerNotificationPreferences } = require('./workerNotificationPreferences');
const { logger } = require('../config/logger');
const { calculateOverallVerificationStatus } = require('../controllers/admin-controller');

function loadThresholds() {
  try {
    const cronConfig = require('../config/cronConfig');
    return normalizeThresholds(cronConfig.documentExpiry?.thresholds || {});
  } catch {
    return normalizeThresholds({});
  }
}

async function loadMandatoryTypeIds() {
  const types = await CertificationType.find({ isMandatory: true }).select('_id requiredFields').lean();
  const map = new Map();
  types.forEach((t) => {
    map.set(String(t._id), t);
  });
  return map;
}

function certRequiresExpiry(cert, typeMap) {
  if (!cert.certificationType) {
    // otherCert: expiry optional unless date present
    return Boolean(cert.expiryDate);
  }
  const t = typeMap.get(String(cert.certificationType));
  if (!t) return Boolean(cert.expiryDate);
  return Array.isArray(t.requiredFields) && t.requiredFields.includes('expiryDate');
}

function certIsMandatory(cert, typeMap) {
  if (!cert.certificationType) return false;
  return typeMap.has(String(cert.certificationType));
}

function documentTitle(cert, certPath) {
  if (certPath === 'otherCertifications') return cert.certificationTitle || 'Other certificate';
  return 'Certification';
}

function buildIdempotencyKey({ certId, threshold, recipientUserId, eventType }) {
  return `${certId}:${threshold}:${recipientUserId}:${eventType}`;
}

function messageForThreshold(title, daysRemaining, threshold) {
  if (threshold === 0 || daysRemaining < 0) {
    return {
      subject: `Expired: ${title}`,
      title: 'Document expired',
      body: `Your ${title} has expired. Please upload a renewed document so compliance can be reassessed.`,
      priority: 'urgent',
    };
  }
  if (threshold <= 7) {
    return {
      subject: `Urgent: ${title} expires in ${daysRemaining} days`,
      title: 'Document expiry — urgent',
      body: `Your ${title} is approaching its expiry date. Please upload your renewed certificate before expiry.`,
      priority: 'urgent',
    };
  }
  if (threshold <= 30) {
    return {
      subject: `Important: ${title} expires in ${daysRemaining} days`,
      title: 'Document expiry — important',
      body: `Your ${title} is approaching its expiry date. Please upload your renewed certificate before the expiry date so your compliance status can be reassessed.`,
      priority: 'high',
    };
  }
  return {
    subject: `Reminder: ${title} expires in ${daysRemaining} days`,
    title: 'Document expiry reminder',
    body: `Your ${title} is approaching its expiry date. Please plan to upload a renewed certificate.`,
    priority: 'normal',
  };
}

async function createWorkerReminder({
  profile,
  user,
  cert,
  certPath,
  calc,
  threshold,
  mandatory,
  typeName,
}) {
  const certId = certStableId(cert) || ensureDocumentKey(cert);
  const eventType = threshold === 0 ? EVENT_TYPES.DOCUMENT_EXPIRED : EVENT_TYPES.DOCUMENT_EXPIRING;
  const idempotencyKey = buildIdempotencyKey({
    certId,
    threshold,
    recipientUserId: String(user._id),
    eventType,
  });

  try {
    const title = typeName || documentTitle(cert, certPath);
    const copy = messageForThreshold(title, calc.daysRemaining, threshold);
    const event = await DocumentExpiryEvent.create({
      idempotencyKey,
      eventType,
      workerUserId: user._id,
      workerProfileId: profile._id,
      certPath,
      certId,
      documentTitle: title,
      threshold,
      expiryDate: cert.expiryDate,
      daysRemaining: calc.daysRemaining,
      mandatory,
      recipientUserId: user._id,
      recipientRole: 'worker',
      channels: [CHANNELS.IN_APP, CHANNELS.EMAIL],
      status: 'CREATED',
    });

    await enqueueInAppFromEvent({
      recipientUserId: user._id,
      title: copy.title,
      message: copy.body,
      priority: copy.priority,
      certId,
      threshold,
      workerProfileId: profile._id,
    });

    const prefs = mergeWorkerNotificationPreferences(user.notificationPreferences || user.workerNotificationPreferences);
    const allowInformational = workerPreferenceAllows(prefs, 'certificationExpiry');
    // Mandatory 7-day / expired always email; others respect prefs
    const forceEmail = mandatory && (threshold <= 7 || threshold === 0);
    if (forceEmail || allowInformational) {
      const expiryLabel = calc.expiryYmd || (cert.expiryDate ? new Date(cert.expiryDate).toISOString().slice(0, 10) : '');
      await enqueueEmailDelivery({
        eventId: event._id,
        recipientUserId: user._id,
        recipientEmail: user.email,
        subject: copy.subject,
        title: copy.title,
        body: copy.body,
        templateKey: `document_expiry_${threshold}`,
        portalPath: '/certifications',
        meta: {
          expiryDate: expiryLabel,
          daysRemaining: calc.daysRemaining,
          documentTitle: title,
        },
      });
    }

    event.status = 'DISPATCHED';
    await event.save();
    return { created: true, eventId: event._id };
  } catch (err) {
    if (err?.code === 11000) {
      return { created: false, duplicate: true };
    }
    throw err;
  }
}

async function processCertArray({
  profile,
  user,
  certs,
  certPath,
  typeMap,
  typeNameById,
  thresholds,
  timeZone,
  results,
}) {
  if (!Array.isArray(certs)) return false;
  let dirty = false;
  let mandatoryTouch = false;

  for (const cert of certs) {
    if (isSuperseded(cert)) continue;
    ensureDocumentKey(cert);
    const requiresExpiry = certRequiresExpiry(cert, typeMap);
    const mandatory = certIsMandatory(cert, typeMap);
    const calc = calculateExpiryStatus({
      expiryDate: cert.expiryDate,
      requiresExpiry,
      timeZone,
      thresholds,
    });
    const prevExpiry = cert.expiryStatus;
    applyExpiryToCert(cert, calc, { requiresExpiry });
    dirty = true;
    results.totalProcessed += 1;

    if (prevExpiry !== calc.expiryStatus) {
      results.statusChanges += 1;
      if (calc.expiryStatus === EXPIRY_STATUS.EXPIRED) results.updatedToExpired += 1;
      if (
        calc.expiryStatus === EXPIRY_STATUS.EXPIRING_SOON ||
        calc.expiryStatus === EXPIRY_STATUS.EXPIRING_URGENT
      ) {
        results.updatedToExpiringSoon += 1;
      }
      if (mandatory) mandatoryTouch = true;
    }

    if (hasVerifiedReplacement(certs, cert)) {
      continue;
    }

    if (!user?._id || !cert.expiryDate) continue;

    const typeName =
      certPath === 'certifications' && cert.certificationType
        ? typeNameById.get(String(cert.certificationType))
        : cert.certificationTitle;

    for (const threshold of calc.dueThresholds) {
      try {
        const r = await createWorkerReminder({
          profile,
          user,
          cert,
          certPath,
          calc,
          threshold,
          mandatory,
          typeName,
        });
        if (r.created) results.notificationsQueued += 1;
      } catch (err) {
        results.errors.push({
          profileId: profile._id,
          certId: certStableId(cert),
          error: err.message,
        });
      }
    }
  }

  return { dirty, mandatoryTouch };
}

/**
 * Main daily job — call from cron after acquiring lock.
 */
async function runDocumentExpiryJob({ timeZone = DEFAULT_TIMEZONE } = {}) {
  const owner = `expiry-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
  const gotLock = await CronLock.acquire('document-expiry-daily', owner, 10 * 60 * 1000);
  if (!gotLock) {
    return {
      success: false,
      skipped: true,
      message: 'Could not acquire cron lock (another instance running)',
    };
  }

  const results = {
    totalProcessed: 0,
    updatedToExpiringSoon: 0,
    updatedToExpired: 0,
    statusChanges: 0,
    notificationsQueued: 0,
    eligibilityRefreshed: 0,
    errors: [],
    certificationTypes: {
      certifications: { processed: 0, updated: 0 },
      otherCertifications: { processed: 0, updated: 0 },
    },
  };

  try {
    const thresholds = loadThresholds();
    const typeMap = await loadMandatoryTypeIds();
    const allTypes = await CertificationType.find({}).select('_id name').lean();
    const typeNameById = new Map(allTypes.map((t) => [String(t._id), t.name]));

    const profiles = await WorkerProfile.find({
      $or: [{ 'certifications.0': { $exists: true } }, { 'otherCertifications.0': { $exists: true } }],
    }).populate('user', 'firstName lastName email notificationPreferences workerNotificationPreferences role active accountLocked');

    const touchedForEligibility = [];

    for (const profile of profiles) {
      try {
        const user = profile.user;
        if (user && (user.active === false || user.accountLocked)) {
          // Still recalc status; skip worker notifications for locked/inactive
        }

        let dirty = false;
        let mandatoryTouch = false;

        const a = await processCertArray({
          profile,
          user: user?.active === false || user?.accountLocked ? null : user,
          certs: profile.certifications,
          certPath: 'certifications',
          typeMap,
          typeNameById,
          thresholds,
          timeZone,
          results,
        });
        if (a?.dirty) {
          dirty = true;
          results.certificationTypes.certifications.processed += profile.certifications?.length || 0;
        }
        if (a?.mandatoryTouch) mandatoryTouch = true;

        const b = await processCertArray({
          profile,
          user: user?.active === false || user?.accountLocked ? null : user,
          certs: profile.otherCertifications,
          certPath: 'otherCertifications',
          typeMap,
          typeNameById,
          thresholds,
          timeZone,
          results,
        });
        if (b?.dirty) {
          dirty = true;
          results.certificationTypes.otherCertifications.processed += profile.otherCertifications?.length || 0;
        }
        if (b?.mandatoryTouch) mandatoryTouch = true;

        if (dirty) {
          try {
            const overall = await calculateOverallVerificationStatus(profile);
            if (profile.verificationStatus) {
              profile.verificationStatus.overall = overall;
            }
          } catch {
            /* overall helper may need lean certs */
          }
          profile.markModified('certifications');
          profile.markModified('otherCertifications');
          await profile.save();
        }

        if (mandatoryTouch) {
          touchedForEligibility.push(profile._id);
        }
      } catch (err) {
        results.errors.push({ profileId: profile._id, error: err.message });
        logger.error('Document expiry profile failed', { profileId: profile._id, error: err.message });
      }
    }

    if (touchedForEligibility.length) {
      try {
        const { refreshEligibilitySummaries } = require('./workerComplianceEvaluationService');
        const refresh = await refreshEligibilitySummaries(touchedForEligibility, { concurrency: 4 });
        results.eligibilityRefreshed = refresh?.refreshed || touchedForEligibility.length;
      } catch (err) {
        results.errors.push({ type: 'eligibility_refresh', error: err.message });
      }
    }

    return { success: true, data: results };
  } finally {
    await CronLock.release('document-expiry-daily', owner);
  }
}

/**
 * Admin manual remind — still idempotent per day.
 */
async function manualRemind({ profileId, certPath, certId, adminUserId }) {
  const profile = await WorkerProfile.findById(profileId).populate(
    'user',
    'firstName lastName email notificationPreferences workerNotificationPreferences',
  );
  if (!profile) {
    const err = new Error('Worker profile not found');
    err.statusCode = 404;
    throw err;
  }
  const certs = profile[certPath];
  if (!Array.isArray(certs)) {
    const err = new Error('Invalid cert path');
    err.statusCode = 400;
    throw err;
  }
  const cert = certs.find((c) => String(c._id) === String(certId) || c.documentKey === certId);
  if (!cert) {
    const err = new Error('Certificate not found');
    err.statusCode = 404;
    throw err;
  }

  const calc = calculateExpiryStatus({ expiryDate: cert.expiryDate, requiresExpiry: true });
  const day = calc.todayYmd || new Date().toISOString().slice(0, 10);
  const stable = certStableId(cert) || ensureDocumentKey(cert);
  const idempotencyKey = `${stable}:manual:${day}:${profile.user._id}`;

  const event = await DocumentExpiryEvent.create({
    idempotencyKey,
    eventType: EVENT_TYPES.MANUAL_REMIND,
    workerUserId: profile.user._id,
    workerProfileId: profile._id,
    certPath,
    certId: stable,
    documentTitle: documentTitle(cert, certPath),
    threshold: calc.daysRemaining != null && calc.daysRemaining < 0 ? 0 : Math.max(0, calc.daysRemaining || 0),
    expiryDate: cert.expiryDate,
    daysRemaining: calc.daysRemaining,
    mandatory: false,
    recipientUserId: profile.user._id,
    recipientRole: 'worker',
    channels: [CHANNELS.IN_APP, CHANNELS.EMAIL],
    metadata: { adminUserId },
  });

  const copy = messageForThreshold(documentTitle(cert, certPath), calc.daysRemaining, 30);
  await enqueueInAppFromEvent({
    recipientUserId: profile.user._id,
    title: copy.title,
    message: copy.body,
    priority: 'high',
    certId: stable,
    threshold: -1,
    workerProfileId: profile._id,
  });
  await enqueueEmailDelivery({
    eventId: event._id,
    recipientUserId: profile.user._id,
    recipientEmail: profile.user.email,
    subject: `[Manual] ${copy.subject}`,
    title: copy.title,
    body: copy.body,
    templateKey: 'document_expiry_manual',
    portalPath: '/certifications',
    meta: { expiryDate: calc.expiryYmd, daysRemaining: calc.daysRemaining },
  });
  event.status = 'DISPATCHED';
  await event.save();
  return event;
}

async function patchExpiryDate({ profileId, certPath, certId, expiryDate, reason, adminUserId }) {
  if (!reason || !String(reason).trim()) {
    const err = new Error('Audit reason is required to change expiry date');
    err.statusCode = 400;
    throw err;
  }
  const profile = await WorkerProfile.findById(profileId);
  if (!profile) {
    const err = new Error('Worker profile not found');
    err.statusCode = 404;
    throw err;
  }
  const certs = profile[certPath];
  const cert = certs?.find((c) => String(c._id) === String(certId) || c.documentKey === certId);
  if (!cert) {
    const err = new Error('Certificate not found');
    err.statusCode = 404;
    throw err;
  }
  const oldValue = cert.expiryDate;
  cert.expiryDate = new Date(expiryDate);
  const calc = calculateExpiryStatus({ expiryDate: cert.expiryDate, requiresExpiry: true });
  applyExpiryToCert(cert, calc, { requiresExpiry: true });
  profile.markModified(certPath);
  await profile.save();

  logger.info('Admin corrected document expiry date', {
    profileId,
    certId: certStableId(cert),
    oldValue,
    newValue: cert.expiryDate,
    reason,
    adminUserId,
  });

  return { cert, oldValue, newValue: cert.expiryDate, calc };
}

/**
 * Upload replacement — preserves history.
 */
async function replaceCertificate({
  profileId,
  certPath,
  certId,
  newCertPayload,
}) {
  const profile = await WorkerProfile.findById(profileId);
  if (!profile) {
    const err = new Error('Worker profile not found');
    err.statusCode = 404;
    throw err;
  }
  const certs = profile[certPath];
  const old = certs?.find((c) => String(c._id) === String(certId) || c.documentKey === certId);
  if (!old) {
    const err = new Error('Certificate not found');
    err.statusCode = 404;
    throw err;
  }
  ensureDocumentKey(old);
  const oldId = certStableId(old);

  const replacement = {
    ...newCertPayload,
    verificationStatus: 'Pending',
    verificationAxis: VERIFICATION_STATUS.PENDING_REVIEW,
    replacementFor: oldId,
  };
  ensureDocumentKey(replacement);
  certs.push(replacement);
  profile.markModified(certPath);
  await profile.save();

  const created = certs[certs.length - 1];
  return { old, replacement: created };
}

module.exports = {
  runDocumentExpiryJob,
  manualRemind,
  patchExpiryDate,
  replaceCertificate,
  buildIdempotencyKey,
};
