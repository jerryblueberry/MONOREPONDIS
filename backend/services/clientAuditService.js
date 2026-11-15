/**
 * ═══════════════════════════════════════════════════════════════
 * CLIENT PROFILE AUDIT SERVICE
 * ═══════════════════════════════════════════════════════════════
 * 
 * Enterprise-grade audit logging for client profile operations.
 * Tracks all modifications, status changes, and critical actions
 * for compliance, debugging, and administrative oversight.
 * 
 * Features:
 * - Automatic change tracking with before/after snapshots
 * - Integration with existing AuditLog model
 * - Winston logger integration for system monitoring
 * - Support for soft deletes and restoration tracking
 * - Profile status transition history
 * 
 * @module services/clientAuditService
 */

const AuditLog = require('../models/AuditLog/audit-log-model');
const { logger } = require('../config/logger');

/**
 * Log client profile creation
 * Records initial profile setup with essential metadata
 * 
 * @param {ObjectId} profileId - Client profile document ID
 * @param {ObjectId} userId - User who created the profile
 * @param {Object} metadata - Initial profile data snapshot
 * @returns {Promise<AuditLog>} Created audit log entry
 */
exports.logProfileCreation = async (profileId, userId, metadata = {}) => {
  try {
    const auditEntry = await AuditLog.create({
      entityType: 'ClientProfile',
      entityId: profileId,
      subjectUserId: userId,
      action: 'created',
      description: `Client profile created - Type: ${metadata.accountType || 'unknown'}`,
      changes: {
        action: 'profile_created',
        accountType: metadata.accountType,
        timestamp: new Date(),
      },
      createdBy: userId,
    });

    logger.info('Client profile audit: Profile created', {
      profileId,
      userId,
      accountType: metadata.accountType,
      auditId: auditEntry._id,
    });

    return auditEntry;
  } catch (error) {
    logger.error('Failed to log client profile creation', {
      error: error.message,
      profileId,
      userId,
    });
    throw error;
  }
};

/**
 * Log profile update with change tracking
 * Captures before/after state for critical fields
 * 
 * @param {ObjectId} profileId - Client profile document ID
 * @param {ObjectId} userId - User who made the update
 * @param {Object} changes - Object containing before/after values
 * @param {string} description - Human-readable description of changes
 * @returns {Promise<AuditLog>} Created audit log entry
 */
exports.logProfileUpdate = async (profileId, userId, changes = {}, description = null) => {
  try {
    const auditEntry = await AuditLog.create({
      entityType: 'ClientProfile',
      entityId: profileId,
      subjectUserId: userId,
      action: 'updated',
      description: description || 'Profile information updated',
      changes: {
        ...changes,
        timestamp: new Date(),
      },
      createdBy: userId,
    });

    logger.info('Client profile audit: Profile updated', {
      profileId,
      userId,
      subjectUserId: userId,
      changedFields: Object.keys(changes.after || changes),
      section: changes.section || changes.source || null,
      auditId: auditEntry._id,
    });

    return auditEntry;
  } catch (error) {
    logger.error('Failed to log client profile update', {
      error: error.message,
      profileId,
      userId,
    });
    // Don't throw - audit logging shouldn't break main flow
    return null;
  }
};

/**
 * Log status transition
 * Tracks profile approval workflow and admin actions
 * 
 * @param {ObjectId} profileId - Client profile document ID
 * @param {ObjectId} userId - User who triggered status change
 * @param {string} fromStatus - Previous status
 * @param {string} toStatus - New status
 * @param {string} reason - Optional reason for status change
 * @returns {Promise<AuditLog>} Created audit log entry
 */
exports.logStatusChange = async (profileId, userId, fromStatus, toStatus, reason = null) => {
  try {
    const auditEntry = await AuditLog.create({
      entityType: 'ClientProfile',
      entityId: profileId,
      subjectUserId: userId,
      action: 'status_changed',
      description: `Status changed from ${fromStatus} → ${toStatus}${reason ? ` (${reason})` : ''}`,
      changes: {
        statusTransition: {
          from: fromStatus,
          to: toStatus,
          reason,
        },
        timestamp: new Date(),
      },
      createdBy: userId,
    });

    logger.info('Client profile audit: Status changed', {
      profileId,
      userId,
      fromStatus,
      toStatus,
      reason,
      auditId: auditEntry._id,
    });

    return auditEntry;
  } catch (error) {
    logger.error('Failed to log client profile status change', {
      error: error.message,
      profileId,
      userId,
      fromStatus,
      toStatus,
    });
    return null;
  }
};

/**
 * Log profile submission for review
 * Marks completion of onboarding process
 * 
 * @param {ObjectId} profileId - Client profile document ID
 * @param {ObjectId} userId - User who submitted the profile
 * @param {number} completeness - Profile completion percentage
 * @returns {Promise<AuditLog>} Created audit log entry
 */
exports.logProfileSubmission = async (profileId, userId, completeness = 100) => {
  try {
    const auditEntry = await AuditLog.create({
      entityType: 'ClientProfile',
      entityId: profileId,
      action: 'submitted',
      description: `Profile submitted for admin review (${completeness}% complete)`,
      changes: {
        action: 'profile_submitted',
        completeness,
        submittedAt: new Date(),
      },
      createdBy: userId,
    });

    logger.info('Client profile audit: Profile submitted', {
      profileId,
      userId,
      completeness,
      auditId: auditEntry._id,
    });

    return auditEntry;
  } catch (error) {
    logger.error('Failed to log client profile submission', {
      error: error.message,
      profileId,
      userId,
    });
    return null;
  }
};

/**
 * Log profile approval
 * Admin verification action
 * 
 * @param {ObjectId} profileId - Client profile document ID
 * @param {ObjectId} adminId - Admin who approved the profile
 * @param {string} notes - Optional approval notes
 * @returns {Promise<AuditLog>} Created audit log entry
 */
exports.logProfileApproval = async (profileId, adminId, notes = null) => {
  try {
    const auditEntry = await AuditLog.create({
      entityType: 'ClientProfile',
      entityId: profileId,
      action: 'approved',
      description: `Profile approved by admin${notes ? `: ${notes}` : ''}`,
      changes: {
        action: 'profile_approved',
        approvedBy: adminId,
        notes,
        timestamp: new Date(),
      },
      createdBy: adminId,
    });

    logger.info('Client profile audit: Profile approved', {
      profileId,
      adminId,
      auditId: auditEntry._id,
    });

    return auditEntry;
  } catch (error) {
    logger.error('Failed to log client profile approval', {
      error: error.message,
      profileId,
      adminId,
    });
    return null;
  }
};

/**
 * Log profile rejection
 * Admin denial action with required reason
 * 
 * @param {ObjectId} profileId - Client profile document ID
 * @param {ObjectId} adminId - Admin who rejected the profile
 * @param {string} reason - Reason for rejection (required)
 * @returns {Promise<AuditLog>} Created audit log entry
 */
exports.logProfileRejection = async (profileId, adminId, reason) => {
  try {
    if (!reason) {
      logger.warn('Profile rejection logged without reason', { profileId, adminId });
    }

    const auditEntry = await AuditLog.create({
      entityType: 'ClientProfile',
      entityId: profileId,
      action: 'rejected',
      description: `Profile rejected: ${reason || 'No reason provided'}`,
      changes: {
        action: 'profile_rejected',
        rejectedBy: adminId,
        reason,
        timestamp: new Date(),
      },
      createdBy: adminId,
    });

    logger.info('Client profile audit: Profile rejected', {
      profileId,
      adminId,
      reason,
      auditId: auditEntry._id,
    });

    return auditEntry;
  } catch (error) {
    logger.error('Failed to log client profile rejection', {
      error: error.message,
      profileId,
      adminId,
    });
    return null;
  }
};

/**
 * Log soft delete
 * Tracks profile deactivation with restoration capability
 * 
 * @param {ObjectId} profileId - Client profile document ID
 * @param {ObjectId} userId - User who deleted the profile (admin or user)
 * @param {string} reason - Reason for deletion
 * @returns {Promise<AuditLog>} Created audit log entry
 */
exports.logProfileDeletion = async (profileId, userId, reason = null) => {
  try {
    const auditEntry = await AuditLog.create({
      entityType: 'ClientProfile',
      entityId: profileId,
      action: 'deleted',
      description: `Profile soft deleted${reason ? `: ${reason}` : ''}`,
      changes: {
        action: 'soft_delete',
        deletedBy: userId,
        reason,
        timestamp: new Date(),
      },
      createdBy: userId,
    });

    logger.warn('Client profile audit: Profile deleted', {
      profileId,
      userId,
      reason,
      auditId: auditEntry._id,
    });

    return auditEntry;
  } catch (error) {
    logger.error('Failed to log client profile deletion', {
      error: error.message,
      profileId,
      userId,
    });
    return null;
  }
};

/**
 * Log profile restoration
 * Tracks undoing of soft delete
 * 
 * @param {ObjectId} profileId - Client profile document ID
 * @param {ObjectId} adminId - Admin who restored the profile
 * @param {string} reason - Reason for restoration
 * @returns {Promise<AuditLog>} Created audit log entry
 */
exports.logProfileRestoration = async (profileId, adminId, reason = null) => {
  try {
    const auditEntry = await AuditLog.create({
      entityType: 'ClientProfile',
      entityId: profileId,
      action: 'updated',
      description: `Profile restored from soft delete${reason ? `: ${reason}` : ''}`,
      changes: {
        action: 'profile_restored',
        restoredBy: adminId,
        reason,
        timestamp: new Date(),
      },
      createdBy: adminId,
    });

    logger.info('Client profile audit: Profile restored', {
      profileId,
      adminId,
      reason,
      auditId: auditEntry._id,
    });

    return auditEntry;
  } catch (error) {
    logger.error('Failed to log client profile restoration', {
      error: error.message,
      profileId,
      adminId,
    });
    return null;
  }
};

/**
 * Get audit history for a profile
 * Retrieves all audit logs for a specific client profile
 * 
 * @param {ObjectId} profileId - Client profile document ID
 * @param {Object} options - Query options (limit, skip, sort)
 * @returns {Promise<Array>} Audit log entries
 */
exports.getProfileAuditHistory = async (profileId, options = {}) => {
  try {
    const {
      limit = 50,
      skip = 0,
      sortBy = '-createdAt',
    } = options;

    const auditLogs = await AuditLog
      .find({
        entityType: 'ClientProfile',
        entityId: profileId,
      })
      .sort(sortBy)
      .limit(limit)
      .skip(skip)
      .populate('createdBy', 'firstName lastName email role')
      .lean();

    logger.debug('Retrieved client profile audit history', {
      profileId,
      count: auditLogs.length,
      limit,
      skip,
    });

    return auditLogs;
  } catch (error) {
    logger.error('Failed to retrieve client profile audit history', {
      error: error.message,
      profileId,
    });
    throw error;
  }
};

/**
 * Get audit summary for a profile
 * Returns aggregated statistics and key events
 * 
 * @param {ObjectId} profileId - Client profile document ID
 * @returns {Promise<Object>} Audit summary statistics
 */
exports.getProfileAuditSummary = async (profileId) => {
  try {
    const summary = await AuditLog.aggregate([
      {
        $match: {
          entityType: 'ClientProfile',
          entityId: profileId,
        },
      },
      {
        $group: {
          _id: '$action',
          count: { $sum: 1 },
          lastOccurrence: { $max: '$createdAt' },
        },
      },
      {
        $project: {
          action: '$_id',
          count: 1,
          lastOccurrence: 1,
          _id: 0,
        },
      },
    ]);

    logger.debug('Generated client profile audit summary', {
      profileId,
      actions: summary.length,
    });

    return summary;
  } catch (error) {
    logger.error('Failed to generate client profile audit summary', {
      error: error.message,
      profileId,
    });
    throw error;
  }
};

module.exports = exports;

