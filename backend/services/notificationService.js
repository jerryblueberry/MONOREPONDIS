const mongoose = require('mongoose');
const Notification = require('../models/notification-model');
const User = require('../models/user-model');
const { logger } = require('../config/logger');
// Note: do not require ClientProfile at module load — it imports this service (cycle).

const SORT_FIELDS = new Set(['createdAt', 'priority']);
const LIST_PROJECTION = '_id title message type read priority createdAt readAt relatedResource metadata';

const VALID_NOTIFICATION_TYPES = Object.freeze([
  'application-status',
  'job-update',
  'message',
  'document-verification',
  'system',
  'payment',
  'certificate-expiry',
  'certificate-status',
  'timesheet-update',
  'progress-note-update',
]);

const VALID_RESOURCE_TYPES = Object.freeze([
  'job',
  'application',
  'profile',
  'message',
  'payment',
  'timesheet',
  'progressNote',
]);

const toObjectId = (value) => {
  if (!value) return value;
  if (value instanceof mongoose.Types.ObjectId) return value;
  if (mongoose.Types.ObjectId.isValid(value)) {
    return new mongoose.Types.ObjectId(value);
  }
  return value;
};

const parseCursor = (value) => {
  if (!value || typeof value !== 'string') return null;
  const splitAt = value.lastIndexOf('_');
  if (splitAt <= 0) return null;
  const date = new Date(value.slice(0, splitAt));
  const id = value.slice(splitAt + 1);
  if (Number.isNaN(date.getTime()) || !mongoose.Types.ObjectId.isValid(id)) return null;
  return { date, id };
};

const cursorFrom = (notification) => {
  if (!notification?.createdAt || !notification?._id) return null;
  return `${new Date(notification.createdAt).toISOString()}_${notification._id}`;
};

/**
 * Notification Service - Handles all notification operations
 * Following industry best practices for scalable notification systems
 */
// Client-specific notification templates (kept separate from worker templates)
const clientNotificationTemplates = {
  profile_status: {
    verified: {
      title: 'Profile Verified',
      message: 'Your client profile has been verified by {{adminName}}. You may now access verified-only features.'
    },
    rejected: {
      title: 'Profile Rejected',
      message: 'Your client profile has been rejected by {{adminName}}. {{rejectionReason}}'
    },
    active: {
      title: 'Account Activated',
      message: 'Your client account has been activated by {{adminName}}. Welcome aboard!'
    },
    unverified: {
      title: 'Profile Unverified',
      message: 'Your client profile was set to unverified by {{adminName}}. Some features may be limited until verification is complete.'
    },
    default: {
      title: 'Profile Status Updated',
      message: 'Your client profile status has been updated to {{status}} by {{adminName}}.'
    }
  },
  admin_note: {
    default: {
      title: 'Message from Admin',
      message: '{{adminMessage}}'
    }
  },
  billing_update: {
    default: {
      title: 'Billing Update',
      message: '{{billingMessage}}'
    }
  }
};

const renderTemplate = (template, vars = {}) => {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    const val = vars[key];
    if (val === undefined || val === null) return '';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  });
};
class NotificationService {
  /**
   * Create a new notification
   * @param {Object} notificationData - Notification data
   * @param {string} notificationData.recipientId - User ID of the recipient
   * @param {string} notificationData.type - Notification type
   * @param {string} notificationData.title - Notification title
   * @param {string} notificationData.message - Notification message
   * @param {Object} notificationData.relatedResource - Related resource info
   * @returns {Promise<Object>} Created notification
   */
  static async createNotification(notificationData) {
    try {
      const {
        recipientId,
        type,
        title,
        message,
        relatedResource = null,
        metadata = null,
      } = notificationData;
      let { priority = 'normal' } = notificationData;

      // Validate required fields
      if (!recipientId || !type || !title || !message) {
        throw new Error('Missing required notification fields');
      }

      if (!VALID_NOTIFICATION_TYPES.includes(type)) {
        throw new Error(`Invalid notification type: ${type}`);
      }

      // Validate priority
      const validPriorities = ['low', 'normal', 'high', 'urgent'];
      if (!validPriorities.includes(priority)) {
        priority = 'normal'; // Default to normal if invalid
      }

      let normalizedResource = null;
      if (relatedResource?.resourceType || relatedResource?.resourceId) {
        const resourceType = relatedResource.resourceType || null;
        if (resourceType && !VALID_RESOURCE_TYPES.includes(resourceType)) {
          throw new Error(`Invalid related resource type: ${resourceType}`);
        }
        normalizedResource = {
          resourceType: resourceType || null,
          resourceId: relatedResource.resourceId
            ? toObjectId(relatedResource.resourceId)
            : undefined,
        };
      }

      // Check if recipient exists
      const recipient = await User.findById(recipientId);
      if (!recipient) {
        throw new Error(`Recipient with ID ${recipientId} not found`);
      }

      // Honour role notification preferences (in-app + category + quiet hours)
      if (recipient.role === 'client') {
        const allowed = await this.shouldNotifyClient(recipientId, type);
        if (!allowed) {
          logger.info(`Notification suppressed by client prefs for ${recipientId}`, { type, title });
          return {
            success: true,
            suppressed: true,
            data: null,
          };
        }
      } else if (recipient.role === 'worker') {
        const allowed = await this.shouldNotifyWorker(recipientId, type);
        if (!allowed) {
          logger.info(`Notification suppressed by worker prefs for ${recipientId}`, { type, title });
          return {
            success: true,
            suppressed: true,
            data: null,
          };
        }
      }

      // Create notification
      const notification = new Notification({
        recipient: recipientId,
        type,
        title,
        message,
        relatedResource: normalizedResource,
        priority,
        metadata: metadata || undefined,
      });

      const savedNotification = await notification.save();
      
      logger.info(`Notification created for user ${recipientId}: ${title}`, {
        priority,
        type
      });
      
      return {
        success: true,
        data: savedNotification
      };

    } catch (error) {
      logger.error('Error creating notification:', error);
      throw error;
    }
  }

  /**
   * Create multiple notifications for multiple recipients
   * @param {Array} notificationsData - Array of notification data
   * @returns {Promise<Object>} Creation results
   */
  static async createBulkNotifications(notificationsData) {
    try {
      if (!Array.isArray(notificationsData) || notificationsData.length === 0) {
        throw new Error('Notifications data must be a non-empty array');
      }

      const results = [];
      const errors = [];

      // Process notifications in parallel for better performance
      const promises = notificationsData.map(async (notificationData, index) => {
        try {
          const result = await this.createNotification(notificationData);
          results.push({ index, success: true, data: result.data });
        } catch (error) {
          errors.push({ index, error: error.message });
        }
      });

      await Promise.all(promises);

      return {
        success: errors.length === 0,
        totalProcessed: notificationsData.length,
        successful: results.length,
        failed: errors.length,
        results,
        errors
      };

    } catch (error) {
      logger.error('Error creating bulk notifications:', error);
      throw error;
    }
  }

  /**
   * Get notifications for a specific user (optimized for polling)
   * @param {string} userId - User ID
   * @param {Object} options - Query options
   * @param {boolean} options.unreadOnly - Only return unread notifications
   * @param {number} options.limit - Limit number of results
   * @param {number} options.skip - Skip number of results
   * @param {string} options.sortBy - Sort field
   * @param {string} options.sortOrder - Sort order (asc/desc)
   * @param {Date} options.since - Only get notifications since this date (for polling)
   * @returns {Promise<Object>} User notifications
   */
  static async getUserNotifications(userId, options = {}) {
    try {
      const {
        unreadOnly = false,
        sortOrder = 'desc',
        since = null
      } = options;
      const sortBy = SORT_FIELDS.has(options.sortBy) ? options.sortBy : 'createdAt';
      const direction = sortOrder === 'asc' ? 1 : -1;
      const requestedLimit = Number.parseInt(options.limit, 10);
      const limit = Math.min(Math.max(Number.isFinite(requestedLimit) ? requestedLimit : 20, 1), 50);
      const cursorMode = options.mode === 'cursor' || Boolean(options.cursor);
      const parsedCursor = cursorMode && sortBy === 'createdAt' && direction === -1
        ? parseCursor(options.cursor)
        : null;

      const query = { recipient: toObjectId(userId) };
      if (unreadOnly) query.read = false;
      if (options.type) query.type = options.type;
      if (since) query.createdAt = { $gt: since };
      if (parsedCursor) {
        query.$or = [
          { createdAt: { $lt: parsedCursor.date } },
          { createdAt: parsedCursor.date, _id: { $lt: new mongoose.Types.ObjectId(parsedCursor.id) } }
        ];
      }

      let skip = 0;
      if (!cursorMode && !since) {
        const page = Number.parseInt(options.page, 10);
        const requestedSkip = Number.parseInt(options.skip, 10);
        if (Number.isFinite(page) && page > 1) skip = (page - 1) * limit;
        else if (Number.isFinite(requestedSkip) && requestedSkip > 0) skip = requestedSkip;
      }

      const sort = { [sortBy]: direction, _id: direction };
      const listQuery = Notification.find(query)
        .sort(sort)
        .skip(cursorMode ? 0 : skip)
        .limit(cursorMode || (!since && skip === 0) ? limit + 1 : limit)
        .select(LIST_PROJECTION)
        .lean();

      let notifications = [];
      let totalCount = 0;
      let hasMore = false;
      let nextCursor = null;

      if (cursorMode) {
        const rows = await listQuery;
        hasMore = rows.length > limit;
        notifications = hasMore ? rows.slice(0, limit) : rows;
        if (hasMore) nextCursor = cursorFrom(notifications[notifications.length - 1]);
      } else if (since) {
        notifications = await listQuery;
        hasMore = false;
      } else if (skip === 0) {
        // Page 1: fetch limit+1 so we can skip countDocuments when there is no next page
        const rows = await listQuery;
        hasMore = rows.length > limit;
        notifications = hasMore ? rows.slice(0, limit) : rows;
        if (hasMore) {
          totalCount = await Notification.countDocuments(query);
        } else {
          totalCount = notifications.length;
        }
      } else {
        const [rows, count] = await Promise.all([
          listQuery,
          Notification.countDocuments(query),
        ]);
        notifications = rows;
        totalCount = count;
        hasMore = skip + notifications.length < totalCount;
      }

      return {
        success: true,
        data: {
          notifications,
          pagination: {
            total: totalCount,
            limit,
            skip,
            hasMore,
            nextCursor
          },
          lastChecked: new Date(),
          hasNewNotifications: notifications.length > 0
        }
      };

    } catch (error) {
      logger.error('Error getting user notifications:', error);
      throw error;
    }
  }

  /**
   * Get unread notifications count (lightweight for polling)
   * @param {string} userId - User ID
   * @returns {Promise<Object>} Unread count
   */
  static async getUnreadCount(userId) {
    try {
      const count = await Notification.getUnreadCount(userId);
      
      return {
        success: true,
        data: {
          unreadCount: count,
          lastChecked: new Date()
        }
      };

    } catch (error) {
      logger.error('Error getting unread count:', error);
      throw error;
    }
  }

  /**
   * Get recent notifications (last 7 days) - optimized for dashboard
   * @param {string} userId - User ID
   * @param {number} limit - Number of notifications to return
   * @returns {Promise<Object>} Recent notifications
   */
  static async getRecentNotifications(userId, limit = 10) {
    try {
      const notifications = await Notification.getRecentNotifications(userId, limit);
      
      return {
        success: true,
        data: {
          notifications,
          lastChecked: new Date()
        }
      };

    } catch (error) {
      logger.error('Error getting recent notifications:', error);
      throw error;
    }
  }

  /**
   * Mark notification as read
   * @param {string} notificationId - Notification ID
   * @param {string} userId - User ID (for security)
   * @returns {Promise<Object>} Update result
   */
  static async markAsRead(notificationId, userId) {
    try {
      const notification = await Notification.findOneAndUpdate(
        { 
          _id: notificationId, 
          recipient: userId 
        },
        { read: true, readAt: new Date() },
        { new: true }
      );

      if (!notification) {
        throw new Error('Notification not found or access denied');
      }

      logger.info(`Notification ${notificationId} marked as read for user ${userId}`);

      return {
        success: true,
        data: notification
      };

    } catch (error) {
      logger.error('Error marking notification as read:', error);
      throw error;
    }
  }

  /**
   * Mark all notifications as read for a user
   * @param {string} userId - User ID
   * @returns {Promise<Object>} Update result
   */
  static async markAllAsRead(userId) {
    try {
      const result = await Notification.updateMany(
        { recipient: userId, read: false },
        { read: true, readAt: new Date() }
      );

      logger.info(`Marked ${result.modifiedCount} notifications as read for user ${userId}`);

      return {
        success: true,
        data: {
          modifiedCount: result.modifiedCount
        }
      };

    } catch (error) {
      logger.error('Error marking all notifications as read:', error);
      throw error;
    }
  }

  /**
   * Delete a notification
   * @param {string} notificationId - Notification ID
   * @param {string} userId - User ID (for security)
   * @returns {Promise<Object>} Deletion result
   */
  static async deleteNotification(notificationId, userId) {
    try {
      const notification = await Notification.findOneAndDelete({
        _id: notificationId,
        recipient: userId
      });

      if (!notification) {
        throw new Error('Notification not found or access denied');
      }

      logger.info(`Notification ${notificationId} deleted for user ${userId}`);

      return {
        success: true,
        data: { deletedId: notificationId }
      };

    } catch (error) {
      logger.error('Error deleting notification:', error);
      throw error;
    }
  }

  /**
   * Get notification statistics for a user
   * @param {string} userId - User ID
   * @returns {Promise<Object>} Notification statistics
   */
  static async getNotificationStats(userId) {
    try {
      const recipient = toObjectId(userId);
      const [total, unread] = await Promise.all([
        Notification.countDocuments({ recipient }),
        Notification.countDocuments({ recipient, read: false }),
      ]);

      return {
        success: true,
        data: {
          total,
          unread,
          read: Math.max(0, total - unread),
        }
      };

    } catch (error) {
      logger.error('Error getting notification stats:', error);
      throw error;
    }
  }

  /**
   * Clean up expired notifications (called by cron job)
   * @returns {Promise<Object>} Cleanup result
   */
  static async cleanupExpiredNotifications() {
    try {
      const result = await Notification.deleteMany({
        createdAt: { $lt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000) } // 60 days ago
      });

      logger.info(`Cleaned up ${result.deletedCount} expired notifications`);

      return {
        success: true,
        data: {
          deletedCount: result.deletedCount
        }
      };

    } catch (error) {
      logger.error('Error cleaning up expired notifications:', error);
      throw error;
    }
  }

  /**
   * Create notification for certification status change
   * @param {string} workerId - Worker user ID
   * @param {string} certificationId - Certification ID
   * @param {string} status - New status
   * @param {string} adminName - Admin who made the change
   * @param {string} certificationTitle - Certification title/name
   * @param {string} rejectionReason - Rejection reason if applicable
   * @returns {Promise<Object>} Notification creation result
   */
  static async createCertificationStatusNotification(workerId, certificationId, status, adminName, certificationTitle, rejectionReason = null) {
    try {
      let title, message;

      switch (status) {
        case 'Verified':
          title = 'Certification Verified';
          message = `Your "${certificationTitle}" certification has been verified by ${adminName}. You can now use this certification for job applications.`;
          break;
        case 'Rejected':
          title = 'Certification Rejected';
          message = `Your "${certificationTitle}" certification has been rejected by ${adminName}. ${rejectionReason ? `Reason: ${rejectionReason}` : 'Please contact support for more details.'}`;
          break;
        case 'Expiring Soon':
          title = 'Certification Expiring Soon';
          message = `Your "${certificationTitle}" certification is expiring soon. Please update your certification to continue using it for job applications.`;
          break;
        case 'Expired':
          title = 'Certification Expired';
          message = `Your "${certificationTitle}" certification has expired. Please upload a new valid certification to continue using it for job applications.`;
          break;
        default:
          title = 'Certification Status Updated';
          message = `Your "${certificationTitle}" certification status has been updated to ${status} by ${adminName}.`;
      }

      return await this.createNotification({
        recipientId: workerId,
        type: 'document-verification',
        title,
        message,
        relatedResource: {
          resourceType: 'profile',
          resourceId: certificationId
        }
      });

    } catch (error) {
      logger.error('Error creating certification status notification:', error);
      throw error;
    }
  }

  /**
   * Create notification for verification status change
   * @param {string} workerId - Worker user ID
   * @param {Object} verificationData - Verification status data
   * @param {string} adminName - Admin who made the change
   * @returns {Promise<Object>} Notification creation result
   */
  static async createVerificationStatusNotification(workerId, verificationData, adminName) {
    try {
      const { identityVerified, skillsVerified, backgroundCheckPassed, overall } = verificationData;
      
      let title, message;

      if (overall === 'Fully Verified') {
        title = 'Profile Fully Verified';
        message = `Congratulations! Your profile has been fully verified by ${adminName}. You now have access to all platform features.`;
      } else if (overall === 'Partially Verified') {
        title = 'Profile Partially Verified';
        message = `Your profile has been partially verified by ${adminName}. Some features may be limited until full verification.`;
      } else {
        title = 'Profile Verification Updated';
        message = `Your profile verification status has been updated by ${adminName}. Current status: ${overall}`;
      }

      return await this.createNotification({
        recipientId: workerId,
        type: 'application-status',
        title,
        message,
        relatedResource: {
          resourceType: 'profile',
          resourceId: workerId
        }
      });

    } catch (error) {
      logger.error('Error creating verification status notification:', error);
      throw error;
    }
  }

  /**
   * Create notification for client profile status change
   * @param {string} recipientId - Client user's ID (recipient)
   * @param {string} clientProfileId - Client profile ID (related resource)
   * @param {string} status - New status (e.g., 'verified', 'rejected', 'active')
   * @param {string} adminName - Admin who made the change
   * @param {string|null} rejectionReason - Optional rejection reason
   * @returns {Promise<Object>} Notification creation result
   */
  static async createClientStatusNotification(recipientId, clientProfileId, status, adminName, rejectionReason = null) {
    try {
      // Choose template based on status with fallback to default
      const tmplGroup = clientNotificationTemplates.profile_status || {};
      const tmpl = tmplGroup[status] || tmplGroup.default || { title: 'Profile Update', message: '' };

      const title = renderTemplate(tmpl.title, { status, adminName, rejectionReason });
      const message = renderTemplate(tmpl.message, { status, adminName, rejectionReason });

      return await this.createNotification({
        recipientId,
        type: 'application-status',
        title,
        message,
        relatedResource: {
          resourceType: 'profile',
          resourceId: clientProfileId
        }
      });
    } catch (error) {
      logger.error('Error creating client status notification:', error);
      throw error;
    }
  }

  /**
   * Verified admin user ids for care-record review fan-out.
   */
  static async listAdminRecipientIds() {
    const admins = await User.find({ role: 'admin', isVerified: true })
      .select('_id')
      .lean();
    return admins.map((row) => String(row._id));
  }

  /**
   * Map notification type / care-record kind → preference gate.
   * @param {string} typeOrKind
   * @returns {'timesheet'|'progressNote'|'document'|'billing'|'matching'|'message'|'session'|null}
   */
  static preferenceKindFor(typeOrKind) {
    const key = String(typeOrKind || '');
    if (key === 'timesheet' || key === 'timesheet-update') return 'timesheet';
    if (key === 'progressNote' || key === 'progress-note-update') return 'progressNote';
    if (key === 'document-verification' || key === 'certificate-status' || key === 'certificate-expiry') {
      return 'document';
    }
    if (key === 'payment') return 'billing';
    if (key === 'job-update' || key === 'application-status') return 'matching';
    if (key === 'message') return 'message';
    if (key === 'system') return 'session';
    return null;
  }

  static isInQuietHours(quietHours, now = new Date()) {
    if (!quietHours?.enabled) return false;
    const parseHm = (value, fallback) => {
      const match = String(value || fallback).match(/^(\d{1,2}):(\d{2})$/);
      if (!match) return null;
      return Number(match[1]) * 60 + Number(match[2]);
    };
    const start = parseHm(quietHours.start, '21:00');
    const end = parseHm(quietHours.end, '07:00');
    if (start == null || end == null) return false;
    const mins = now.getHours() * 60 + now.getMinutes();
    if (start === end) return true;
    if (start < end) return mins >= start && mins < end;
    return mins >= start || mins < end;
  }

  /**
   * Gate worker in-app notifications via WorkerProfile prefs (Phase 2).
   * @param {string} workerUserId
   * @param {string} eventKind
   */
  static async shouldNotifyWorker(workerUserId, eventKind) {
    if (!workerUserId || !mongoose.Types.ObjectId.isValid(String(workerUserId))) {
      return false;
    }
    const WorkerProfile = require('../models/worker-profile-model');
    const {
      mergeWorkerNotificationPreferences,
      workerPreferenceAllows,
    } = require('./workerNotificationPreferences');
    const profile = await WorkerProfile.findOne({ user: workerUserId })
      .select('notificationPreferences')
      .lean();
    if (!profile) return true;

    const prefs = mergeWorkerNotificationPreferences(profile.notificationPreferences);
    if (prefs.inApp?.enabled === false) return false;
    if (!workerPreferenceAllows(prefs, eventKind)) return false;
    if (this.isInQuietHours(prefs.quietHours) && String(eventKind || '').toLowerCase() !== 'message') {
      return false;
    }
    return true;
  }

  /**
   * Gate client in-app notifications via ClientProfile prefs.
   * @param {string} clientUserId
   * @param {string} eventKind - care-record kind or notification type
   */
  static async shouldNotifyClient(clientUserId, eventKind) {
    if (!clientUserId || !mongoose.Types.ObjectId.isValid(String(clientUserId))) {
      return false;
    }
    // Lazy require avoids ClientProfile ↔ NotificationService circular load
    const ClientProfile = require('../models/client-profile-model');
    const profile = await ClientProfile.findOne({ user: clientUserId })
      .select('notificationPreferences')
      .lean();
    if (!profile) return true;

    const prefs = profile.notificationPreferences || {};
    if (prefs.inApp && prefs.inApp.enabled === false) return false;

    const kind = this.preferenceKindFor(eventKind) || eventKind;
    const emailPrefs = prefs.email || {};
    if (kind === 'timesheet' && emailPrefs.timesheetUpdates === false) return false;
    if (kind === 'progressNote' && emailPrefs.progressNoteUpdates === false) return false;
    if (kind === 'document' && emailPrefs.documentAlerts === false) return false;
    if (kind === 'billing' && emailPrefs.billingAlerts === false) return false;
    if (kind === 'matching' && emailPrefs.matchingAlerts === false) return false;
    if (kind === 'session' && emailPrefs.sessionReminders === false) return false;
    // message: in-app master switch already applied above

    if (this.isInQuietHours(prefs.quietHours) && kind !== 'message') {
      // Allow urgent SMS paths elsewhere; suppress routine in-app during quiet hours
      return false;
    }
    return true;
  }

  /**
   * Soft-fail fan-out for care-record lifecycle events.
   * Never throws into the calling care-record transaction.
   */
  static async notifyCareRecordEvent({
    recipients = [],
    type,
    title,
    message,
    resourceType,
    resourceId,
    action,
    priority = 'normal',
    adminId = null,
    timesheetId = null,
    excludeRecipientIds = [],
  } = {}) {
    try {
      if (!type || !title || !message || !resourceType || !resourceId) {
        logger.warn('notifyCareRecordEvent skipped: missing required fields', { type, action });
        return { success: false, created: 0 };
      }

      const excluded = new Set(
        (excludeRecipientIds || []).map((id) => String(id)).filter(Boolean),
      );
      const uniqueRecipients = [...new Set(
        (recipients || []).map((id) => String(id)).filter((id) => id && !excluded.has(id)),
      )];

      if (!uniqueRecipients.length) {
        return { success: true, created: 0 };
      }

      const payload = uniqueRecipients.map((recipientId) => ({
        recipientId,
        type,
        title,
        message,
        priority,
        relatedResource: {
          resourceType,
          resourceId,
        },
        metadata: {
          source: 'system',
          action: action || undefined,
          adminId: adminId || undefined,
          timesheetId: timesheetId || undefined,
        },
      }));

      const result = await this.createBulkNotifications(payload);
      return {
        success: result.success,
        created: result.successful || 0,
        failed: result.failed || 0,
      };
    } catch (error) {
      logger.error('notifyCareRecordEvent failed (soft)', {
        error: error.message,
        type,
        action,
        resourceId: String(resourceId || ''),
      });
      return { success: false, created: 0, error: error.message };
    }
  }
}

module.exports = NotificationService;
