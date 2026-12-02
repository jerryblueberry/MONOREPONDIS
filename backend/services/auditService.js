const mongoose = require('mongoose');
const AuditLog = require('../models/AuditLog/audit-log-model');
const { logger } = require('../config/logger');
const AppError = require('../utils/appError');

/**
 * Compliance audit writer.
 * Progress-note writes use failClosed=true so a failed audit aborts the business action.
 * Timesheet writes keep soft-fail for backward compatibility unless failClosed is set.
 */
class AuditService {
  /**
   * @param {Object} params
   * @param {boolean} [params.failClosed=true]
   * @param {import('mongoose').ClientSession|null} [params.session]
   */
  static requestMetaFromReq(req) {
    if (!req) return {};
    const forwarded = req.headers?.['x-forwarded-for'];
    const ipFromForwarded = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '';
    const ipAddress = ipFromForwarded || req.ip || req.socket?.remoteAddress || undefined;
    const userAgent = req.headers?.['user-agent']
      ? String(req.headers['user-agent']).slice(0, 512)
      : undefined;
    return {
      ...(ipAddress ? { ipAddress: String(ipAddress).slice(0, 64) } : {}),
      ...(userAgent ? { userAgent } : {}),
    };
  }

  static async logProgressNoteAction({
    entityId,
    action,
    createdBy,
    description,
    changes = null,
    subjectUserId = null,
    session = null,
    failClosed = true,
    ipAddress = null,
    userAgent = null,
    req = null,
  }) {
    try {
      const requestMeta = {
        ...AuditService.requestMetaFromReq(req),
        ...(ipAddress ? { ipAddress: String(ipAddress).slice(0, 64) } : {}),
        ...(userAgent ? { userAgent: String(userAgent).slice(0, 512) } : {}),
      };
      const docs = await AuditLog.create(
        [
          {
            entityType: 'ProgressNote',
            entityId,
            action,
            description,
            changes,
            createdBy,
            ...(subjectUserId ? { subjectUserId } : {}),
            ...requestMeta,
          },
        ],
        session ? { session } : undefined,
      );

      const auditEntry = Array.isArray(docs) ? docs[0] : docs;
      logger.info('ProgressNote audit recorded', {
        entityId: String(entityId),
        action,
        actorId: String(createdBy),
      });
      return auditEntry;
    } catch (error) {
      logger.error('ProgressNote audit write failed', {
        entityId: String(entityId),
        action,
        error: error.message,
      });
      if (failClosed) {
        throw new AppError(
          'Unable to record audit trail for this action',
          500,
          undefined,
          true,
          'AUDIT_FAILED',
        );
      }
      return null;
    }
  }

  static async logTimesheetAction({
    entityId,
    action,
    createdBy,
    description,
    changes = null,
    subjectUserId = null,
    session = null,
    failClosed = false,
    ipAddress = null,
    userAgent = null,
    req = null,
  }) {
    try {
      const requestMeta = {
        ...AuditService.requestMetaFromReq(req),
        ...(ipAddress ? { ipAddress: String(ipAddress).slice(0, 64) } : {}),
        ...(userAgent ? { userAgent: String(userAgent).slice(0, 512) } : {}),
      };
      const docs = await AuditLog.create(
        [
          {
            entityType: 'Timesheet',
            entityId,
            action,
            description,
            changes,
            createdBy,
            ...(subjectUserId ? { subjectUserId } : {}),
            ...requestMeta,
          },
        ],
        session ? { session } : undefined,
      );
      const auditEntry = Array.isArray(docs) ? docs[0] : docs;
      logger.info('Timesheet audit recorded', {
        entityId: String(entityId),
        action,
        actorId: String(createdBy),
      });
      return auditEntry;
    } catch (error) {
      logger.error('Timesheet audit write failed', {
        entityId: String(entityId),
        action,
        error: error.message,
      });
      if (failClosed) {
        throw new AppError(
          'Unable to record audit trail for this action',
          500,
          undefined,
          true,
          'AUDIT_FAILED',
        );
      }
      return null;
    }
  }

  static async getAuditLogs(entityType, entityId, options = {}) {
    const { page = 1, limit = 20, sort = { createdAt: -1 } } = options;
    const skip = (page - 1) * limit;

    const [logs, total] = await Promise.all([
      AuditLog.find({ entityType, entityId })
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .populate('createdBy', 'firstName lastName email name')
        .lean(),
      AuditLog.countDocuments({ entityType, entityId }),
    ]);

    return {
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static async getProgressNotesAuditLogs(progressNoteIds, options = {}) {
    const {
      page = 1,
      limit = 50,
      sort = { createdAt: -1 },
      skipCount = false,
    } = options;
    const skip = (page - 1) * limit;

    const match = {
      entityType: 'ProgressNote',
      entityId: { $in: progressNoteIds },
    };

    const logsPromise = AuditLog.find(match)
      .select('entityType entityId action description changes createdBy createdAt subjectUserId')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate('createdBy', 'firstName lastName email name')
      .lean();

    if (skipCount) {
      const logs = await logsPromise;
      return {
        logs,
        pagination: {
          page,
          limit,
          total: logs.length,
          totalPages: logs.length ? 1 : 0,
        },
      };
    }

    const [logs, total] = await Promise.all([
      logsPromise,
      AuditLog.countDocuments(match),
    ]);

    return {
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Admin org-wide care-record audit feed (Timesheet + ProgressNote).
   * Never returns note content — description/changes only (already redacted at write).
   */
  static async listCareRecordAudits(filters = {}, options = {}) {
    const {
      entityType,
      action,
      entityId,
      createdBy,
      subjectUserId,
      startDate,
      endDate,
      q,
    } = filters;
    const page = Math.max(parseInt(options.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(options.limit, 10) || 25, 1), 100);
    const skip = (page - 1) * limit;

    const match = {
      entityType: { $in: ['Timesheet', 'ProgressNote'] },
    };

    if (entityType === 'Timesheet' || entityType === 'ProgressNote') {
      match.entityType = entityType;
    }
    if (action) match.action = action;
    if (entityId) {
      if (!mongoose.Types.ObjectId.isValid(String(entityId))) {
        throw new AppError('Invalid record id', 400, undefined, true, 'VALIDATION_FAILED');
      }
      match.entityId = new mongoose.Types.ObjectId(String(entityId));
    }
    if (createdBy && mongoose.Types.ObjectId.isValid(String(createdBy))) {
      match.createdBy = new mongoose.Types.ObjectId(String(createdBy));
    }
    if (subjectUserId && mongoose.Types.ObjectId.isValid(String(subjectUserId))) {
      match.subjectUserId = new mongoose.Types.ObjectId(String(subjectUserId));
    }
    if (startDate || endDate) {
      match.createdAt = {};
      if (startDate) match.createdAt.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        // Date-only filters (YYYY-MM-DD) include the full local end day.
        if (String(endDate).length <= 10 && !Number.isNaN(end.getTime())) {
          end.setHours(23, 59, 59, 999);
        }
        match.createdAt.$lte = end;
      }
    }
    if (q && String(q).trim()) {
      const escaped = String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      match.description = { $regex: escaped, $options: 'i' };
    }

    const [logs, total, actionBreakdown] = await Promise.all([
      AuditLog.find(match)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('createdBy', 'firstName lastName email role')
        .populate('subjectUserId', 'firstName lastName email role')
        .lean(),
      AuditLog.countDocuments(match),
      AuditLog.aggregate([
        { $match: match },
        { $group: { _id: { entityType: '$entityType', action: '$action' }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 40 },
      ]),
    ]);

    return {
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
      summary: {
        byTypeAction: actionBreakdown.map((row) => ({
          entityType: row._id.entityType,
          action: row._id.action,
          count: row.count,
        })),
      },
    };
  }
}

module.exports = AuditService;
