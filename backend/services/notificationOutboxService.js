const crypto = require('crypto');
const NotificationDelivery = require('../models/Platform/notification-delivery-model');
const NotificationService = require('./notificationService');
const { deliver } = require('../utils/mailer');
const { DELIVERY_STATUS, CHANNELS } = require('../constants/documentExpiry');
const { logger } = require('../config/logger');
const { buildDocumentExpiryEmail } = require('../emailTemplates/document-expiry/buildDocumentExpiryEmail');

const BACKOFF_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000, 6 * 60 * 60_000];

async function enqueueEmailDelivery({
  eventId,
  recipientUserId,
  recipientEmail,
  subject,
  title,
  body,
  templateKey,
  portalPath,
  meta,
}) {
  if (!recipientEmail) {
    logger.warn('Skip email enqueue — no recipient email', { recipientUserId, eventId });
    return null;
  }
  return NotificationDelivery.create({
    eventId,
    channel: CHANNELS.EMAIL,
    recipientUserId,
    recipientEmail,
    status: DELIVERY_STATUS.QUEUED,
    nextAttemptAt: new Date(),
    payload: { subject, title, body, templateKey, portalPath, meta },
  });
}

async function enqueueInAppFromEvent({
  recipientUserId,
  title,
  message,
  priority,
  certId,
  threshold,
  workerProfileId,
}) {
  return NotificationService.createNotification({
    recipientId: recipientUserId,
    type: 'certificate-expiry',
    title,
    message,
    priority: priority || 'normal',
    relatedResource: {
      resourceType: 'profile',
      resourceId: workerProfileId,
    },
    metadata: {
      source: 'automated',
      action: 'document_expiry',
      certId,
      threshold,
    },
  });
}

/**
 * Claim and process QUEUED/FAILED deliveries ready for retry.
 */
async function processOutbox({ limit = 40, lockMs = 120_000 } = {}) {
  const owner = `outbox-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
  const now = new Date();
  const results = { claimed: 0, sent: 0, failed: 0, dead: 0, errors: [] };

  for (let i = 0; i < limit; i += 1) {
    const lockedUntil = new Date(now.getTime() + lockMs);
    const job = await NotificationDelivery.findOneAndUpdate(
      {
        channel: CHANNELS.EMAIL,
        status: { $in: [DELIVERY_STATUS.QUEUED, DELIVERY_STATUS.FAILED] },
        nextAttemptAt: { $lte: now },
        $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }],
      },
      {
        $set: {
          status: DELIVERY_STATUS.PROCESSING,
          lockedUntil,
          lockOwner: owner,
          lastAttemptAt: now,
        },
        $inc: { attempts: 1 },
      },
      { sort: { nextAttemptAt: 1 }, new: true },
    );

    if (!job) break;
    results.claimed += 1;

    try {
      const html =
        job.payload?.meta?.html ||
        buildDocumentExpiryEmail({
          title: job.payload?.title || 'Document expiry reminder',
          body: job.payload?.body || '',
          portalPath: job.payload?.portalPath || '/certifications',
          meta: job.payload?.meta || {},
        });

      const sendResult = await deliver({
        to: job.recipientEmail,
        subject: job.payload?.subject || 'AecusCare document reminder',
        html,
      });

      if (sendResult?.success === false) {
        throw new Error(sendResult.error || 'Email send failed');
      }

      job.status = DELIVERY_STATUS.SENT_TO_PROVIDER;
      job.sentAt = new Date();
      job.providerMessageId = sendResult?.messageId || undefined;
      job.error = undefined;
      job.lockedUntil = undefined;
      job.lockOwner = undefined;
      await job.save();
      results.sent += 1;
    } catch (err) {
      const attempts = job.attempts || 1;
      const maxAttempts = job.maxAttempts || 5;
      job.error = err.message;
      job.lockedUntil = undefined;
      job.lockOwner = undefined;

      if (attempts >= maxAttempts) {
        job.status = DELIVERY_STATUS.DEAD;
        results.dead += 1;
      } else {
        job.status = DELIVERY_STATUS.FAILED;
        const delay = BACKOFF_MS[Math.min(attempts - 1, BACKOFF_MS.length - 1)];
        job.nextAttemptAt = new Date(Date.now() + delay);
        results.failed += 1;
      }
      await job.save();
      results.errors.push({ id: job._id, error: err.message });
      logger.error('Notification outbox delivery failed', {
        deliveryId: job._id,
        attempts,
        error: err.message,
      });
    }
  }

  return results;
}

async function listDeliveries({ status, page = 1, limit = 50 } = {}) {
  const filter = {};
  if (status) filter.status = status;
  const skip = (Math.max(1, page) - 1) * limit;
  const [items, total] = await Promise.all([
    NotificationDelivery.find(filter)
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(Math.min(limit, 100))
      .populate('recipientUserId', 'firstName lastName email')
      .lean(),
    NotificationDelivery.countDocuments(filter),
  ]);
  return { items, total, page, limit };
}

module.exports = {
  enqueueEmailDelivery,
  enqueueInAppFromEvent,
  processOutbox,
  listDeliveries,
};
