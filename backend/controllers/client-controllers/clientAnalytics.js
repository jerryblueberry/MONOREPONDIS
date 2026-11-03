/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENT ANALYTICS CONTROLLER
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Production-ready controller for analytics and insights (read-only):
 * - Engagement metrics
 * - Activity history (from changeHistory)
 * - Audit log (with filters)
 * 
 * Features:
 * - Read-only operations
 * - Efficient queries with pagination
 * - Filtering and sorting
 * 
 * @module controllers/client-controllers/clientAnalytics
 */

const ClientProfile = require('../../models/client-profile-model');
const { logger } = require('../../config/logger');

/**
 * GET /api/client/analytics/engagement
 * Get engagement metrics
 */
exports.getEngagement = async (req, res, next) => {
  try {
    const userId = req.user._id;
    
    const profile = await ClientProfile.findOne({ user: userId })
      .select('engagementMetrics')
      .lean();
    
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    res.status(200).json({
      success: true,
      data: {
        engagementMetrics: profile.engagementMetrics || {
          lastLogin: null,
          totalLogins: 0,
          jobsPosted: 0,
          jobsActive: 0,
          workersContacted: 0,
          messagesExchanged: 0,
          lastJobPostedAt: null,
          lastWorkerContactedAt: null,
          profileViewCount: 0,
          averageResponseTime: null,
        },
      },
    });
  } catch (error) {
    logger.error('Error fetching engagement metrics', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * GET /api/client/analytics/activity
 * Get activity history from changeHistory
 */
exports.getActivity = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { limit = 50, skip = 0, field, changeType } = req.query;
    
    const profile = await ClientProfile.findOne({ user: userId })
      .select('changeHistory')
      .lean();
    
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    let activities = profile.changeHistory || [];
    
    // Filter by field
    if (field) {
      activities = activities.filter(activity => activity.field === field);
    }
    
    // Filter by changeType
    if (changeType) {
      activities = activities.filter(activity => activity.changeType === changeType);
    }
    
    // Sort by changedAt (newest first)
    activities.sort((a, b) => new Date(b.changedAt) - new Date(a.changedAt));
    
    // Pagination
    const total = activities.length;
    const paginated = activities.slice(parseInt(skip), parseInt(skip) + parseInt(limit));
    
    res.status(200).json({
      success: true,
      data: {
        activities: paginated,
        pagination: {
          total,
          limit: parseInt(limit),
          skip: parseInt(skip),
          hasMore: parseInt(skip) + parseInt(limit) < total,
        },
      },
    });
  } catch (error) {
    logger.error('Error fetching activity history', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * GET /api/client/analytics/audit-log
 * Get audit log (from changeHistory with enhanced filters)
 */
exports.getAuditLog = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { 
      limit = 50, 
      skip = 0, 
      field, 
      changeType, 
      startDate, 
      endDate,
      changedBy 
    } = req.query;
    
    const profile = await ClientProfile.findOne({ user: userId })
      .select('changeHistory')
      .populate('changeHistory.changedBy', 'name email')
      .lean();
    
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    let auditLogs = profile.changeHistory || [];
    
    // Filter by field
    if (field) {
      auditLogs = auditLogs.filter(log => log.field === field);
    }
    
    // Filter by changeType
    if (changeType) {
      auditLogs = auditLogs.filter(log => log.changeType === changeType);
    }
    
    // Filter by changedBy
    if (changedBy) {
      auditLogs = auditLogs.filter(log => 
        log.changedBy?.toString() === changedBy || 
        log.changedBy?._id?.toString() === changedBy
      );
    }
    
    // Filter by date range
    if (startDate) {
      const start = new Date(startDate);
      auditLogs = auditLogs.filter(log => new Date(log.changedAt) >= start);
    }
    if (endDate) {
      const end = new Date(endDate);
      auditLogs = auditLogs.filter(log => new Date(log.changedAt) <= end);
    }
    
    // Sort by changedAt (newest first)
    auditLogs.sort((a, b) => new Date(b.changedAt) - new Date(a.changedAt));
    
    // Pagination
    const total = auditLogs.length;
    const paginated = auditLogs.slice(parseInt(skip), parseInt(skip) + parseInt(limit));
    
    res.status(200).json({
      success: true,
      data: {
        auditLogs: paginated,
        pagination: {
          total,
          limit: parseInt(limit),
          skip: parseInt(skip),
          hasMore: parseInt(skip) + parseInt(limit) < total,
        },
      },
    });
  } catch (error) {
    logger.error('Error fetching audit log', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

