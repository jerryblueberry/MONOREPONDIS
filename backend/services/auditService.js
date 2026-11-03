const AuditLog = require('../models/AuditLog/audit-log-model');
const { logger } = require('../config/logger');

class AuditService {
  /**
   * Create audit log entry for progress note actions
   * @param {Object} params
   * @param {string} params.entityId - Progress note ID
   * @param {string} params.action - Action performed (created, updated, deleted, etc.)
   * @param {string} params.createdBy - User ID who performed the action
   * @param {string} params.description - Optional description of the action
   * @param {Object} params.changes - Optional changes snapshot
   */
  static async logProgressNoteAction({ entityId, action, createdBy, description, changes = null }) {
    try {
      const auditEntry = new AuditLog({
        entityType: 'ProgressNote',
        entityId,
        action,
        description,
        changes,
        createdBy
      });

      await auditEntry.save();
      logger.info(`Audit log created for ProgressNote ${entityId}: ${action}`);
      
      return auditEntry;
    } catch (error) {
      logger.error('Error creating audit log:', error);
      // Don't throw error to avoid breaking main functionality
      return null;
    }
  }

  /**
   * Create audit log entry for timesheet actions
   * @param {Object} params
   * @param {string} params.entityId - Timesheet ID
   * @param {string} params.action - Action performed
   * @param {string} params.createdBy - User ID who performed the action
   * @param {string} params.description - Optional description
   * @param {Object} params.changes - Optional changes snapshot
   */
  static async logTimesheetAction({ entityId, action, createdBy, description, changes = null }) {
    try {
      const auditEntry = new AuditLog({
        entityType: 'Timesheet',
        entityId,
        action,
        description,
        changes,
        createdBy
      });

      await auditEntry.save();
      logger.info(`Audit log created for Timesheet ${entityId}: ${action}`);
      
      return auditEntry;
    } catch (error) {
      logger.error('Error creating audit log:', error);
      return null;
    }
  }

  /**
   * Get audit logs for a specific entity
   * @param {string} entityType - 'ProgressNote' or 'Timesheet'
   * @param {string} entityId - Entity ID
   * @param {Object} options - Query options
   */
  static async getAuditLogs(entityType, entityId, options = {}) {
    try {
      const { page = 1, limit = 20, sort = { createdAt: -1 } } = options;
      
      const skip = (page - 1) * limit;
      
      const [logs, total] = await Promise.all([
        AuditLog.find({ entityType, entityId })
          .sort(sort)
          .skip(skip)
          .limit(limit)
          .populate('createdBy', 'name email')
          .lean(),
        
        AuditLog.countDocuments({ entityType, entityId })
      ]);

      return {
        logs,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      logger.error('Error fetching audit logs:', error);
      throw error;
    }
  }

  /**
   * Get audit logs for multiple progress notes
   * @param {Array} progressNoteIds - Array of progress note IDs
   * @param {Object} options - Query options
   */
  static async getProgressNotesAuditLogs(progressNoteIds, options = {}) {
    try {
      const { page = 1, limit = 50, sort = { createdAt: -1 } } = options;
      
      const skip = (page - 1) * limit;
      
      const [logs, total] = await Promise.all([
        AuditLog.find({ 
          entityType: 'ProgressNote', 
          entityId: { $in: progressNoteIds } 
        })
          .sort(sort)
          .skip(skip)
          .limit(limit)
          .populate('createdBy', 'name email')
          .lean(),
        
        AuditLog.countDocuments({ 
          entityType: 'ProgressNote', 
          entityId: { $in: progressNoteIds } 
        })
      ]);

      return {
        logs,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      logger.error('Error fetching progress notes audit logs:', error);
      throw error;
    }
  }
}

module.exports = AuditService;
