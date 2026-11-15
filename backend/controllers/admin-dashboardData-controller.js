const asyncHandler = require('express-async-handler');
const User = require('../models/user-model');
const WorkerProfile = require('../models/worker-profile-model');
const ClientProfile = require('../models/client-profile-model');
const WorkerReference = require('../models/worker-reference-model');
const Notification = require('../models/notification-model');
const Timesheet = require('../models/TimeSheet/time-sheet-model');
const ProgressNote = require('../models/ProgressNote/progress-note-model');
const AuditLog = require('../models/AuditLog/audit-log-model');
const DocumentTracking = require('../models/documets-tracking-model');
const Questionnaire = require('../models/reference-questions-model');
const AppError = require('../utils/appError');
const { logger } = require('../config/logger');
const {
  getOrLoadAdminDashboardCache,
} = require('../utils/adminDashboardCache');

/**
 * Admin Dashboard Data Controller
 * Provides comprehensive analytics and metrics for admin dashboard
 * Following industry best practices for SaaS dashboard APIs
 */

// Get comprehensive dashboard overview with key metrics
exports.getDashboardOverview = asyncHandler(async (req, res) => {
  try {
    const startTime = Date.now();
    const requestId = `dashboard-overview-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    // Enhanced query parameters for flexible analytics
    const { 
      period = '30d',
      compareWith = '7d', // For trending comparisons
      includeDetailed = 'true'
    } = req.query;

    logger.info('📊 Starting dashboard overview analysis', {
      requestId,
      adminId: req.user._id,
      adminEmail: req.user.email,
      adminRole: req.user.role,
      period,
      compareWith,
      timestamp: new Date().toISOString()
    });

    // Parallel execution of all analytics queries for optimal performance
    // Using Promise.allSettled for resilience - if one query fails, others continue
    const results = await Promise.allSettled([
      getUserStatistics(period),
      getWorkerStatistics(period),
      getClientStatistics(period),
      getReferenceStatistics(period),
      getNotificationStatistics(period),
      getTimesheetStatistics(period),
      getRecentActivity(20),
      getSystemHealthMetrics(),
      // Additional metrics for comprehensive insights
      getEngagementMetrics(period),
      getTrendingInsights(period, compareWith)
    ]);

    // Extract successful results
    const [
      userStats,
      workerStats,
      clientStats,
      referenceStats,
      notificationStats,
      timesheetStats,
      recentActivity,
      systemHealth,
      engagementMetrics,
      trendingInsights
    ] = results.map(result => result.status === 'fulfilled' ? result.value : {});

    const executionTime = Date.now() - startTime;

    logger.info('✅ Dashboard overview analysis completed', {
      requestId,
      executionTime: `${executionTime}ms`,
      successfulQueries: results.filter(r => r.status === 'fulfilled').length,
      failedQueries: results.filter(r => r.status === 'rejected').length,
      timestamp: new Date().toISOString()
    });

    // Build comprehensive response
    const response = {
      success: true,
      message: 'Dashboard overview data retrieved successfully',
      requestId,
      timestamp: new Date().toISOString(),
      executionTime: `${executionTime}ms`,
      period,
      data: {
        // Core metrics overview - most important KPIs
        overview: {
          totalUsers: userStats.totalUsers || 0,
          totalWorkers: workerStats.totalWorkers || 0,
          activeWorkers: workerStats.activeWorkers || 0,
          totalClients: clientStats.totalClients || 0, // Active clients only (excludes soft-deleted)
          deletedClients: clientStats.deletedClients || 0, // Soft-deleted count for analytics
          activeClients: clientStats.activeClients || 0,
          totalReferences: referenceStats.totalReferences || 0,
          pendingReferences: referenceStats.pendingReferences || 0,
          totalTimesheets: timesheetStats.totalTimesheets || 0,
          pendingTimesheets: timesheetStats.pendingTimesheets || 0,
          
          // New KPIs
          totalJobs: engagementMetrics?.totalJobs || 0,
          activeJobs: engagementMetrics?.activeJobs || 0,
          completionRate: clientStats.onboardingCompletionRate || 0,
          referenceCompletionRate: referenceStats.completionRate || 0,
          
          // Trending indicators
          trending: {
            users: userStats.trend || {},
            workers: workerStats.trend || {},
            clients: clientStats.trend || {},
            engagement: engagementMetrics?.trend || {}
          }
        },
        
        // Detailed analytics by category
        userAnalytics: userStats,
        workerAnalytics: workerStats,
        clientAnalytics: clientStats,
        referenceAnalytics: referenceStats,
        notificationAnalytics: notificationStats,
        timesheetAnalytics: timesheetStats,
        engagementMetrics,
        
        // Insights and recommendations
        insights: trendingInsights,
        
        // Activity and health
        recentActivity,
        systemHealth,
        
        // Meta information
        meta: {
          dataFreshness: 'real-time',
          cacheStatus: 'none', // Will implement caching
          queriesExecuted: results.length,
          queriesSucceeded: results.filter(r => r.status === 'fulfilled').length,
          queriesFailed: results.filter(r => r.status === 'rejected').length
        }
      }
    };

    // Include detailed breakdown if requested
    if (includeDetailed === 'true') {
      response.data.detailed = {
        workersBySkills: workerStats.topSkills || [],
        clientsByRegion: clientStats.topServiceRegions || [],
        referencesByStatus: referenceStats.referencesByStatus || {},
        activityHeatmap: engagementMetrics?.activityHeatmap || []
      };
    }

    res.status(200).json(response);

  } catch (error) {
    logger.error('💥 Error in getDashboardOverview:', {
      error: error.message,
      stack: error.stack,
      adminId: req.user?._id,
      timestamp: new Date().toISOString()
    });

    throw new AppError(error.message || 'Failed to retrieve dashboard overview', 500);
  }
});

// Get detailed user analytics
exports.getUserAnalytics = asyncHandler(async (req, res) => {
  try {
    const { period = '30d', groupBy = 'day' } = req.query;
    
    const userAnalytics = await getUserStatistics(period, groupBy);
    
    res.status(200).json({
      success: true,
      data: userAnalytics
    });
  } catch (error) {
    logger.error('Error in getUserAnalytics:', error);
    throw new AppError(error.message || 'Failed to retrieve user analytics', 500);
  }
});

// Get worker performance metrics
exports.getWorkerPerformanceMetrics = asyncHandler(async (req, res) => {
  try {
    const { period = '30d', limit = 50 } = req.query;
    
    const performanceMetrics = await getWorkerPerformanceMetrics(period, limit);
    
    res.status(200).json({
      success: true,
      data: performanceMetrics
    });
  } catch (error) {
    logger.error('Error in getWorkerPerformanceMetrics:', error);
    throw new AppError(error.message || 'Failed to retrieve worker performance metrics', 500);
  }
});

// Get reference check analytics
exports.getReferenceAnalytics = asyncHandler(async (req, res) => {
  try {
    const { period = '30d', status } = req.query;
    
    const referenceAnalytics = await getReferenceStatistics(period, status);
    
    res.status(200).json({
      success: true,
      data: referenceAnalytics
    });
  } catch (error) {
    logger.error('Error in getReferenceAnalytics:', error);
    throw new AppError(error.message || 'Failed to retrieve reference analytics', 500);
  }
});

// Get timesheet analytics
exports.getTimesheetAnalytics = asyncHandler(async (req, res) => {
  try {
    const { period = '30d', status } = req.query;
    
    const timesheetAnalytics = await getTimesheetStatistics(period, status);
    
    res.status(200).json({
      success: true,
      data: timesheetAnalytics
    });
  } catch (error) {
    logger.error('Error in getTimesheetAnalytics:', error);
    throw new AppError(error.message || 'Failed to retrieve timesheet analytics', 500);
  }
});

// Get system health metrics
exports.getSystemHealth = asyncHandler(async (req, res) => {
  try {
    const systemHealth = await getSystemHealthMetrics();
    
    res.status(200).json({
      success: true,
      data: systemHealth
    });
  } catch (error) {
    logger.error('Error in getSystemHealth:', error);
    throw new AppError(error.message || 'Failed to retrieve system health metrics', 500);
  }
});

// Get recent activity feed
exports.getRecentActivity = asyncHandler(async (req, res) => {
  try {
    const { limit = 20, type } = req.query;
    
    const recentActivity = await getRecentActivity(limit, type);
    
    res.status(200).json({
      success: true,
      data: recentActivity
    });
  } catch (error) {
    logger.error('Error in getRecentActivity:', error);
    throw new AppError(error.message || 'Failed to retrieve recent activity', 500);
  }
});

// Get notification analytics
exports.getNotificationAnalytics = asyncHandler(async (req, res) => {
  try {
    const { period = '30d', type } = req.query;
    
    const notificationAnalytics = await getNotificationStatistics(period, type);
    
    res.status(200).json({
      success: true,
      data: notificationAnalytics
    });
  } catch (error) {
    logger.error('Error in getNotificationAnalytics:', error);
    throw new AppError(error.message || 'Failed to retrieve notification analytics', 500);
  }
});

// Helper Functions

async function getUserStatistics(period = '30d', groupBy = 'day') {
  const dateFilter = getDateFilter(period);
  
  const [
    totalUsers,
    usersByRole,
    usersByStatus,
    userGrowth,
    userActivity
  ] = await Promise.all([
    User.countDocuments(),
    User.aggregate([
      { $group: { _id: '$role', count: { $sum: 1 } } }
    ]),
    User.aggregate([
      { $group: { _id: '$isVerified', count: { $sum: 1 } } }
    ]),
    User.aggregate([
      { $match: { createdAt: dateFilter } },
      { $group: { _id: getGroupByField(groupBy, '$createdAt'), count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]),
    User.aggregate([
      { $match: { lastActiveAt: dateFilter } },
      { $group: { _id: getGroupByField(groupBy, '$lastActiveAt'), count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ])
  ]);

  return {
    totalUsers,
    usersByRole: usersByRole.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {}),
    verifiedUsers: usersByStatus.find(item => item._id === true)?.count || 0,
    unverifiedUsers: usersByStatus.find(item => item._id === false)?.count || 0,
    userGrowth,
    userActivity
  };
}

async function getWorkerStatistics(period = '30d', groupBy = 'day') {
  const dateFilter = getDateFilter(period);
  
  const [
    totalWorkers,
    workersByVerification,
    workersByOnboarding,
    workerGrowth,
    topSkills,
    averageHourlyRate
  ] = await Promise.all([
    WorkerProfile.countDocuments(),
    WorkerProfile.aggregate([
      { $group: { _id: '$verificationStatus.overall', count: { $sum: 1 } } }
    ]),
    WorkerProfile.aggregate([
      { $group: { _id: '$onboardingStep', count: { $sum: 1 } } }
    ]),
    WorkerProfile.aggregate([
      { $match: { createdAt: dateFilter } },
      { $group: { _id: getGroupByField(groupBy, '$createdAt'), count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]),
    WorkerProfile.aggregate([
      { $unwind: '$skillTags' },
      { $group: { _id: '$skillTags', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]),
    WorkerProfile.aggregate([
      { $group: { _id: null, avgRate: { $avg: '$expectedHourlyRate' } } }
    ])
  ]);

  const activeWorkers = await WorkerProfile.countDocuments({
    lastActiveDate: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
  });

  return {
    totalWorkers,
    activeWorkers,
    workersByVerification: workersByVerification.reduce((acc, item) => {
      acc[item._id || 'Unverified'] = item.count;
      return acc;
    }, {}),
    workersByOnboarding: workersByOnboarding.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {}),
    workerGrowth,
    topSkills,
    averageHourlyRate: averageHourlyRate[0]?.avgRate || 0
  };
}

/**
 * Get comprehensive client statistics
 * Provides client analytics including onboarding status, account types, and preferences
 * Optimized for performance with parallel aggregation pipelines
 */
async function getClientStatistics(period = '30d', groupBy = 'day') {
  const dateFilter = getDateFilter(period);
  
  // Base filter to exclude soft-deleted clients (best practice for active statistics)
  // Since isDeleted has select: false, we need to explicitly query it
  const activeFilter = { isDeleted: { $ne: true } };
  
  // Filter for deleted clients (for analytics tracking)
  const deletedFilter = { isDeleted: true };
  
  const [
    totalClients,
    deletedClientsCount,
    clientsByAccountType,
    clientsByStatus,
    clientsByOnboarding,
    clientGrowth,
    topSupportCategories,
    topServiceRegions,
    onboardingCompletionRate
  ] = await Promise.all([
    // Total active clients count (excludes soft-deleted)
    ClientProfile.countDocuments(activeFilter),
    
    // Count of soft-deleted clients (for analytics/data usage tracking)
    ClientProfile.countDocuments(deletedFilter),
    
    // Clients by account type (individual vs organization) - active only
    ClientProfile.aggregate([
      { $match: activeFilter },
      { $group: { _id: '$accountType', count: { $sum: 1 } } }
    ]),
    
    // Clients by status (draft, submitted, verified, active) - active only
    ClientProfile.aggregate([
      { $match: activeFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]),
    
    // Clients by onboarding progress step - active only
    ClientProfile.aggregate([
      { $match: activeFilter },
      { $group: { _id: '$progressStep', count: { $sum: 1 } } }
    ]),
    
    // Client growth over time - active only
    ClientProfile.aggregate([
      { $match: { ...activeFilter, createdAt: dateFilter } },
      { $group: { _id: getGroupByField(groupBy, '$createdAt'), count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]),
    
    // Top support categories requested - active only
    ClientProfile.aggregate([
      { $match: activeFilter },
      { $unwind: { path: '$preferences.supportCategories', preserveNullAndEmptyArrays: true } },
      { $match: { 'preferences.supportCategories': { $exists: true, $ne: null } } },
      { $group: { _id: '$preferences.supportCategories', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]),
    
    // Top service regions (locations) - active only
    ClientProfile.aggregate([
      { $match: activeFilter },
      { $unwind: { path: '$preferences.serviceRegions', preserveNullAndEmptyArrays: true } },
      { $match: { 'preferences.serviceRegions': { $exists: true, $ne: null, $ne: '' } } },
      { $group: { _id: '$preferences.serviceRegions', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]),
    
    // Onboarding completion rate - active only
    ClientProfile.aggregate([
      { $match: activeFilter },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          completed: {
            $sum: {
              $cond: [
                { $eq: ['$profileCompleteness.percentage', 100] },
                1,
                0
              ]
            }
          },
          averageCompletion: { $avg: '$profileCompleteness.percentage' }
        }
      }
    ])
  ]);

  // Calculate active clients (verified or active status in last 30 days) - excludes deleted
  const activeClients = await ClientProfile.countDocuments({
    ...activeFilter,
    status: { $in: ['verified', 'active'] },
    updatedAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
  });

  // Calculate clients awaiting verification (submitted but not verified) - excludes deleted
  const pendingVerification = await ClientProfile.countDocuments({
    ...activeFilter,
    status: 'submitted'
  });

  const completionStats = onboardingCompletionRate[0] || { total: 0, completed: 0, averageCompletion: 0 };

  return {
    totalClients, // Active clients only (excludes soft-deleted)
    deletedClients: deletedClientsCount, // Soft-deleted count for analytics
    activeClients,
    pendingVerification,
    clientsByAccountType: clientsByAccountType.reduce((acc, item) => {
      acc[item._id || 'unknown'] = item.count;
      return acc;
    }, {}),
    clientsByStatus: clientsByStatus.reduce((acc, item) => {
      acc[item._id || 'unknown'] = item.count;
      return acc;
    }, {}),
    clientsByOnboarding: clientsByOnboarding.reduce((acc, item) => {
      acc[item._id ? `Step ${item._id}` : 'Not Started'] = item.count;
      return acc;
    }, {}),
    clientGrowth,
    topSupportCategories,
    topServiceRegions,
    onboardingCompletionRate: completionStats.total > 0 
      ? (completionStats.completed / completionStats.total) * 100 
      : 0,
    averageOnboardingProgress: completionStats.averageCompletion || 0
  };
}

async function getReferenceStatistics(period = '30d', status) {
  const dateFilter = getDateFilter(period);
  const matchFilter = { createdAt: dateFilter };
  if (status) matchFilter.status = status;

  const [
    totalReferences,
    referencesByStatus,
    referenceGrowth,
    completionRate,
    averageCompletionTime
  ] = await Promise.all([
    WorkerReference.countDocuments(),
    WorkerReference.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]),
    WorkerReference.aggregate([
      { $match: matchFilter },
      { $group: { _id: getGroupByField('day', '$createdAt'), count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]),
    WorkerReference.aggregate([
      { $group: { 
        _id: null, 
        total: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } }
      } }
    ]),
    WorkerReference.aggregate([
      { $match: { status: 'Completed' } },
      { $group: { 
        _id: null, 
        avgTime: { $avg: { $subtract: ['$completedAt', '$createdAt'] } }
      } }
    ])
  ]);

  const completionStats = completionRate[0] || { total: 0, completed: 0 };
  const avgCompletionTime = averageCompletionTime[0]?.avgTime || 0;

  return {
    totalReferences,
    pendingReferences: referencesByStatus.find(item => item._id === 'Pending')?.count || 0,
    referencesByStatus: referencesByStatus.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {}),
    referenceGrowth,
    completionRate: completionStats.total > 0 ? (completionStats.completed / completionStats.total) * 100 : 0,
    averageCompletionTime: avgCompletionTime / (1000 * 60 * 60 * 24) // Convert to days
  };
}

async function getNotificationStatistics(period = '30d', type) {
  const dateFilter = getDateFilter(period);
  const matchFilter = { createdAt: dateFilter };
  if (type) matchFilter.type = type;

  const [
    totalNotifications,
    notificationsByType,
    notificationGrowth,
    readRate,
    unreadCount
  ] = await Promise.all([
    Notification.countDocuments(),
    Notification.aggregate([
      { $group: { _id: '$type', count: { $sum: 1 } } }
    ]),
    Notification.aggregate([
      { $match: matchFilter },
      { $group: { _id: getGroupByField('day', '$createdAt'), count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]),
    Notification.aggregate([
      { $group: { 
        _id: null, 
        total: { $sum: 1 },
        read: { $sum: { $cond: [{ $eq: ['$read', true] }, 1, 0] } }
      } }
    ]),
    Notification.countDocuments({ read: false })
  ]);

  const readStats = readRate[0] || { total: 0, read: 0 };

  return {
    totalNotifications,
    notificationsByType: notificationsByType.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {}),
    notificationGrowth,
    readRate: readStats.total > 0 ? (readStats.read / readStats.total) * 100 : 0,
    unreadCount
  };
}

async function getTimesheetStatistics(period = '30d', status) {
  const dateFilter = getDateFilter(period);
  const matchFilter = { createdAt: dateFilter };
  if (status) matchFilter.status = status;

  const [
    totalTimesheets,
    timesheetsByStatus,
    timesheetGrowth,
    totalHours,
    averageHoursPerTimesheet
  ] = await Promise.all([
    Timesheet.countDocuments(),
    Timesheet.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]),
    Timesheet.aggregate([
      { $match: matchFilter },
      { $group: { _id: getGroupByField('day', '$createdAt'), count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]),
    Timesheet.aggregate([
      { $group: { _id: null, totalHours: { $sum: '$totalHours' } } }
    ]),
    Timesheet.aggregate([
      { $group: { _id: null, avgHours: { $avg: '$totalHours' } } }
    ])
  ]);

  const pendingTimesheets = timesheetsByStatus.find(item => item._id === 'pending_review')?.count || 0;

  return {
    totalTimesheets,
    pendingTimesheets,
    timesheetsByStatus: timesheetsByStatus.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {}),
    timesheetGrowth,
    totalHours: totalHours[0]?.totalHours || 0,
    averageHoursPerTimesheet: averageHoursPerTimesheet[0]?.avgHours || 0
  };
}

async function getRecentActivity(limit = 20, type) {
  const matchFilter = {};
  if (type) matchFilter.entityType = type;

  logger.info('🔍 Fetching recent activity', {
    limit,
    type,
    matchFilter
  });

  const recentActivity = await AuditLog.find(matchFilter)
    .populate('createdBy', 'firstName lastName email')
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  logger.info('📋 Recent activity results', {
    count: recentActivity.length,
    activities: recentActivity.map(a => ({
      type: a.entityType,
      action: a.action,
      description: a.description,
      createdBy: a.createdBy?.firstName + ' ' + a.createdBy?.lastName
    }))
  });

  return recentActivity.map(activity => ({
    id: activity._id,
    type: activity.entityType,
    action: activity.action,
    description: activity.description,
    createdBy: activity.createdBy,
    createdAt: activity.createdAt,
    changes: activity.changes
  }));
}

async function getSystemHealthMetrics() {
  const [
    totalDocuments,
    documentUsage,
    systemErrors,
    activeUsers
  ] = await Promise.all([
    DocumentTracking.countDocuments(),
    DocumentTracking.aggregate([
      { $group: { 
        _id: null, 
        totalDocs: { $sum: { $size: '$overAlldocuments' } },
        usedDocs: { $sum: { $cond: [{ $eq: ['$isUsed', true] }, 1, 0] } }
      } }
    ]),
    // This would typically come from a system logs table
    Promise.resolve({ errorCount: 0, lastError: null }),
    User.countDocuments({ 
      lastActiveAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } 
    })
  ]);

  const docStats = documentUsage[0] || { totalDocs: 0, usedDocs: 0 };

  return {
    totalDocuments: docStats.totalDocs,
    documentUsageRate: docStats.totalDocs > 0 ? (docStats.usedDocs / docStats.totalDocs) * 100 : 0,
    activeUsers,
    systemErrors,
    uptime: process.uptime(),
    memoryUsage: process.memoryUsage(),
    timestamp: new Date().toISOString()
  };
}

async function getWorkerPerformanceMetrics(period = '30d', limit = 50) {
  const dateFilter = getDateFilter(period);

  const performanceMetrics = await WorkerProfile.aggregate([
    {
      $lookup: {
        from: 'timesheets',
        localField: 'user',
        foreignField: 'workerId',
        as: 'timesheets'
      }
    },
    {
      $lookup: {
        from: 'progressnotes',
        localField: 'user',
        foreignField: 'workerId',
        as: 'progressNotes'
      }
    },
    {
      $addFields: {
        totalHours: { $sum: '$timesheets.totalHours' },
        totalTimesheets: { $size: '$timesheets' },
        totalProgressNotes: { $size: '$progressNotes' },
        averageRating: { $avg: '$ratings.overall' }
      }
    },
    {
      $project: {
        user: 1,
        skillTags: 1,
        expectedHourlyRate: 1,
        verificationStatus: 1,
        totalHours: 1,
        totalTimesheets: 1,
        totalProgressNotes: 1,
        averageRating: 1,
        lastActiveDate: 1
      }
    },
    { $sort: { totalHours: -1 } },
    { $limit: parseInt(limit) }
  ]);

  return performanceMetrics;
}

// Utility Functions

function getDateFilter(period) {
  const now = new Date();
  let startDate;

  switch (period) {
    case '7d':
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case '30d':
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    case '90d':
      startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      break;
    case '1y':
      startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
      break;
    default:
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }

  return { $gte: startDate };
}

function getGroupByField(groupBy, field) {
  switch (groupBy) {
    case 'hour':
      return { $dateToString: { format: '%Y-%m-%d %H:00', date: field } };
    case 'day':
      return { $dateToString: { format: '%Y-%m-%d', date: field } };
    case 'week':
      return { $dateToString: { format: '%Y-W%U', date: field } };
    case 'month':
      return { $dateToString: { format: '%Y-%m', date: field } };
    default:
      return { $dateToString: { format: '%Y-%m-%d', date: field } };
  }
}

// ============================================================================
// NEW ENHANCED HELPER FUNCTIONS - Production-Ready & Optimized
// ============================================================================

/**
 * Get engagement metrics for platform activity
 * Tracks user engagement, job activity, and overall platform health
 */
async function getEngagementMetrics(period = '30d') {
  try {
    const dateFilter = getDateFilter(period);
    const Job = require('../models/job-model');
    
    const [
      jobStats,
      workerActivityStats,
      clientActivityStats,
      activityHeatmap
    ] = await Promise.all([
      // Job statistics
      Promise.all([
        Job.countDocuments(),
        Job.countDocuments({ status: { $in: ['open', 'in-progress'] } }),
        Job.countDocuments({ createdAt: dateFilter }),
        Job.aggregate([
          { $group: { _id: '$status', count: { $sum: 1 } } }
        ])
      ]),
      
      // Worker engagement - active workers with recent logins/updates
      User.aggregate([
        { $match: { role: 'worker', lastActiveAt: dateFilter } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$lastActiveAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
        { $limit: 30 }
      ]),
      
      // Client engagement - active clients
      User.aggregate([
        { $match: { role: 'client', lastActiveAt: dateFilter } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$lastActiveAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
        { $limit: 30 }
      ]),
      
      // Activity heatmap - by day of week and hour
      User.aggregate([
        { $match: { lastActiveAt: dateFilter } },
        {
          $group: {
            _id: {
              dayOfWeek: { $dayOfWeek: '$lastActiveAt' },
              hour: { $hour: '$lastActiveAt' }
            },
            count: { $sum: 1 }
          }
        },
        { $sort: { '_id.dayOfWeek': 1, '_id.hour': 1 } }
      ])
    ]);

    const [totalJobs, activeJobs, newJobs, jobsByStatus] = jobStats;

    return {
      totalJobs,
      activeJobs,
      newJobs,
      jobsByStatus: jobsByStatus.reduce((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {}),
      workerEngagement: {
        activeCount: workerActivityStats.length,
        dailyActivity: workerActivityStats
      },
      clientEngagement: {
        activeCount: clientActivityStats.length,
        dailyActivity: clientActivityStats
      },
      activityHeatmap,
      engagementScore: calculateEngagementScore({
        totalJobs,
        activeJobs,
        workerActivity: workerActivityStats.length,
        clientActivity: clientActivityStats.length
      }),
      trend: {
        direction: newJobs > 0 ? 'up' : 'stable',
        percentage: calculatePercentageChange(newJobs, totalJobs)
      }
    };
  } catch (error) {
    logger.error('Error in getEngagementMetrics:', error);
    return {};
  }
}

/**
 * Get trending insights and recommendations
 * Provides actionable insights based on data trends
 */
async function getTrendingInsights(period = '30d', compareWith = '7d') {
  try {
    const insights = [];
    
    // Get current and comparison period data
    const currentDateFilter = getDateFilter(period);
    const previousDateFilter = getDateFilter(compareWith, true); // Get previous period
    
    const [currentData, previousData] = await Promise.all([
      Promise.all([
        User.countDocuments({ createdAt: currentDateFilter }),
        User.countDocuments({ role: 'worker', createdAt: currentDateFilter }),
        User.countDocuments({ role: 'client', createdAt: currentDateFilter })
      ]),
      Promise.all([
        User.countDocuments({ createdAt: previousDateFilter }),
        User.countDocuments({ role: 'worker', createdAt: previousDateFilter }),
        User.countDocuments({ role: 'client', createdAt: previousDateFilter })
      ])
    ]);

    const [currentUsers, currentWorkers, currentClients] = currentData;
    const [previousUsers, previousWorkers, previousClients] = previousData;

    // Generate insights
    const userChangePercentage = calculatePercentageChange(currentUsers, previousUsers);
    const workerChangePercentage = calculatePercentageChange(currentWorkers, previousWorkers);
    const clientChangePercentage = calculatePercentageChange(currentClients, previousClients);

    // Strong growth insight (only if previous period had data)
    if (currentUsers > previousUsers * 1.2 && previousUsers > 0) {
      insights.push({
        type: 'success',
        category: 'growth',
        title: 'Strong User Growth',
        description: `User registrations increased by ${userChangePercentage}% compared to previous period`,
        metric: currentUsers,
        change: currentUsers - previousUsers,
        changePercentage: userChangePercentage,
        priority: 'high'
      });
    } else if (currentUsers > 0 && previousUsers === 0) {
      insights.push({
        type: 'success',
        category: 'growth',
        title: 'New User Registrations',
        description: `${currentUsers} new user${currentUsers !== 1 ? 's' : ''} registered in this period`,
        metric: currentUsers,
        change: currentUsers,
        changePercentage: 100,
        priority: 'medium'
      });
    }

    // Declining worker registration (only if previous period had data)
    if (currentWorkers < previousWorkers * 0.8 && previousWorkers > 0) {
      insights.push({
        type: 'warning',
        category: 'attention',
        title: 'Worker Registration Declining',
        description: `Worker registrations declined by ${Math.abs(workerChangePercentage)}%. Consider reviewing marketing strategies.`,
        metric: currentWorkers,
        change: currentWorkers - previousWorkers,
        changePercentage: workerChangePercentage,
        priority: 'high',
        actionable: true,
        suggestedActions: [
          'Review worker onboarding process',
          'Check marketing campaign performance',
          'Gather feedback from recent worker sign-ups'
        ]
      });
    }

    // Check for platform balance (worker to client ratio)
    const ClientProfile = require('../models/client-profile-model');
    const WorkerProfile = require('../models/worker-profile-model');
    
    const [activeWorkerCount, activeClientCount] = await Promise.all([
      WorkerProfile.countDocuments({ onboardingStatus: { $ne: 'draft' } }),
      ClientProfile.countDocuments({ status: { $in: ['verified', 'active'] } })
    ]);

    const ratio = activeClientCount > 0 ? (activeWorkerCount / activeClientCount) : 0;
    
    if (ratio < 1) {
      insights.push({
        type: 'warning',
        category: 'balance',
        title: 'Worker Supply Below Demand',
        description: `You have ${activeClientCount} active clients but only ${activeWorkerCount} active workers`,
        metric: ratio.toFixed(2),
        priority: 'high',
        actionable: true,
        suggestedActions: [
          'Increase worker recruitment efforts',
          'Review worker benefits and compensation',
          'Launch targeted worker acquisition campaigns'
        ]
      });
    }

    // Pending items insights
    const WorkerReference = require('../models/worker-reference-model');
    const pendingReferences = await WorkerReference.countDocuments({ 
      status: { $in: ['Pending', 'EmailSent', 'Viewed'] }
    });

    if (pendingReferences > 10) {
      insights.push({
        type: 'info',
        category: 'action_required',
        title: 'High Number of Pending References',
        description: `${pendingReferences} reference checks are pending. Follow up may be needed.`,
        metric: pendingReferences,
        priority: 'medium',
        actionable: true,
        suggestedActions: [
          'Send reminder emails to references',
          'Contact workers for alternative references',
          'Review reference completion workflow'
        ]
      });
    }

    return {
      insights,
      summary: {
        totalInsights: insights.length,
        highPriority: insights.filter(i => i.priority === 'high').length,
        actionableInsights: insights.filter(i => i.actionable).length
      },
      trends: {
        userGrowth: {
          current: currentUsers,
          previous: previousUsers,
          change: currentUsers - previousUsers,
          changePercentage: calculatePercentageChange(currentUsers, previousUsers),
          direction: currentUsers > previousUsers ? 'up' : currentUsers < previousUsers ? 'down' : 'stable'
        },
        workerGrowth: {
          current: currentWorkers,
          previous: previousWorkers,
          change: currentWorkers - previousWorkers,
          changePercentage: calculatePercentageChange(currentWorkers, previousWorkers),
          direction: currentWorkers > previousWorkers ? 'up' : currentWorkers < previousWorkers ? 'down' : 'stable'
        },
        clientGrowth: {
          current: currentClients,
          previous: previousClients,
          change: currentClients - previousClients,
          changePercentage: calculatePercentageChange(currentClients, previousClients),
          direction: currentClients > previousClients ? 'up' : currentClients < previousClients ? 'down' : 'stable'
        }
      }
    };
  } catch (error) {
    logger.error('Error in getTrendingInsights:', error);
    return { insights: [], summary: {}, trends: {} };
  }
}

/**
 * Calculate engagement score (0-100)
 * Higher score means better platform engagement
 */
function calculateEngagementScore({ totalJobs, activeJobs, workerActivity, clientActivity }) {
  let score = 0;
  
  // Job activity score (40 points)
  if (totalJobs > 0) {
    const jobActivityRate = activeJobs / totalJobs;
    score += jobActivityRate * 40;
  }
  
  // Worker engagement (30 points)
  if (workerActivity > 0) {
    score += Math.min((workerActivity / 10) * 30, 30); // Max 30 points
  }
  
  // Client engagement (30 points)
  if (clientActivity > 0) {
    score += Math.min((clientActivity / 10) * 30, 30); // Max 30 points
  }
  
  return Math.min(Math.round(score), 100);
}

/**
 * Calculate percentage change between two values
 * Handles edge cases: division by zero, null values, infinity
 */
function calculatePercentageChange(current, previous) {
  // Handle null/undefined
  if (current == null || previous == null) return 0;
  
  // If previous is 0
  if (previous === 0) {
    if (current === 0) return 0;
    if (current > 0) return 100; // Cap at 100% for new data
    return -100; // Cap at -100% for negative
  }
  
  // Calculate percentage
  const percentage = ((current - previous) / previous) * 100;
  
  // Cap at reasonable limits to avoid extreme values
  if (percentage > 999) return 999;
  if (percentage < -999) return -999;
  if (!isFinite(percentage)) return 0;
  
  return Math.round(percentage);
}

/**
 * Get date filter with support for previous period comparison
 */
function getDateFilter(period, isPrevious = false) {
  const now = new Date();
  let startDate;
  
  const periodMap = {
    '7d': 7,
    '14d': 14,
    '30d': 30,
    '60d': 60,
    '90d': 90
  };
  
  const days = periodMap[period] || 30;
  
  if (isPrevious) {
    // Get the previous period (e.g., if period is 7d, get 7-14 days ago)
    startDate = new Date(now.getTime() - (days * 2 * 24 * 60 * 60 * 1000));
    const endDate = new Date(now.getTime() - (days * 24 * 60 * 60 * 1000));
    return { $gte: startDate, $lte: endDate };
  }
  
  startDate = new Date(now.getTime() - (days * 24 * 60 * 60 * 1000));
  return { $gte: startDate };
}

const DASHBOARD_PERIODS = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 };

function dashboardPeriod(value) {
  return DASHBOARD_PERIODS[value] ? value : '30d';
}

function periodWindow(period) {
  const days = DASHBOARD_PERIODS[period] || 30;
  const now = Date.now();
  return {
    currentStart: new Date(now - days * 24 * 60 * 60 * 1000),
    previousStart: new Date(now - days * 2 * 24 * 60 * 60 * 1000)
  };
}

function changePercent(current, previous) {
  if (!previous) return current ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}

/**
 * Counts only. Indexed countDocuments (not $facet scans) so headline
 * numbers paint before the heavier breakdowns finish.
 */
exports.getDashboardKpis = asyncHandler(async (req, res) => {
  const period = dashboardPeriod(req.query.period);
  const cacheKey = `kpis:${period}`;

  const { payload, fromCache } = await getOrLoadAdminDashboardCache(cacheKey, async () => {
    const { currentStart, previousStart } = periodWindow(period);
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      usersNow,
      usersBefore,
      totalWorkers,
      activeWorkers,
      workersNow,
      workersBefore,
      totalClients,
      deletedClients,
      activeClientCount,
      clientsNow,
      clientsBefore,
      completedClients,
      pendingReferences,
      completedReferences,
      totalReferences,
      pendingTimesheets,
      submittedClients,
    ] = await Promise.all([
      User.estimatedDocumentCount(),
      User.countDocuments({ createdAt: { $gte: currentStart } }),
      User.countDocuments({ createdAt: { $gte: previousStart, $lt: currentStart } }),
      WorkerProfile.estimatedDocumentCount(),
      WorkerProfile.countDocuments({ lastActiveDate: { $gte: weekAgo } }),
      WorkerProfile.countDocuments({ createdAt: { $gte: currentStart } }),
      WorkerProfile.countDocuments({ createdAt: { $gte: previousStart, $lt: currentStart } }),
      // Soft-delete middleware excludes deleted unless isDeleted is in the filter.
      ClientProfile.countDocuments({}),
      ClientProfile.countDocuments({ isDeleted: true }),
      ClientProfile.countDocuments({
        status: { $in: ['verified', 'active'] },
        updatedAt: { $gte: monthAgo },
      }),
      ClientProfile.countDocuments({ createdAt: { $gte: currentStart } }),
      ClientProfile.countDocuments({
        createdAt: { $gte: previousStart, $lt: currentStart },
      }),
      ClientProfile.countDocuments({ 'profileCompleteness.percentage': 100 }),
      WorkerReference.countDocuments({ status: 'Pending' }),
      WorkerReference.countDocuments({ status: 'Completed' }),
      WorkerReference.estimatedDocumentCount(),
      Timesheet.countDocuments({ status: 'pending_review' }),
      ClientProfile.countDocuments({ status: 'submitted' }),
    ]);

    return {
      status: 'success',
      data: {
        period,
        totalUsers,
        totalWorkers,
        activeWorkers,
        totalClients,
        deletedClients,
        activeClients: activeClientCount,
        submittedClients,
        pendingReferences,
        pendingTimesheets,
        completionRate: totalClients
          ? Math.round((completedClients / totalClients) * 100)
          : 0,
        referenceCompletionRate: totalReferences
          ? Math.round((completedReferences / totalReferences) * 100)
          : 0,
        trending: {
          users: changePercent(usersNow, usersBefore),
          workers: changePercent(workersNow, workersBefore),
          clients: changePercent(clientsNow, clientsBefore),
        },
      },
    };
  });

  res.set('Cache-Control', 'private, max-age=120');
  res.set('X-Admin-Dashboard-Cache', fromCache ? 'HIT' : 'MISS');
  res.status(200).json(payload);
});

/**
 * Breakdowns, activity, and health for the admin dashboard.
 * Prefer indexed counts / projected aggregations over full-document scans.
 */
exports.getDashboardDetails = asyncHandler(async (req, res) => {
  const period = dashboardPeriod(req.query.period);
  const cacheKey = `details:${period}`;

  const { payload, fromCache } = await getOrLoadAdminDashboardCache(cacheKey, async () => {
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const results = await Promise.allSettled([
      User.aggregate([
        { $sortByCount: '$role' },
      ]),
      WorkerProfile.aggregate([
        { $sortByCount: '$verificationStatus.overall' },
      ]),
      ClientProfile.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        { $sortByCount: '$status' },
      ]),
      WorkerReference.aggregate([{ $sortByCount: '$status' }]),
      Timesheet.aggregate([{ $sortByCount: '$status' }]),
      Notification.estimatedDocumentCount(),
      Notification.countDocuments({ read: false }),
      WorkerProfile.aggregate([
        { $match: { 'skillTags.0': { $exists: true } } },
        { $project: { _id: 0, skillTags: 1 } },
        { $unwind: '$skillTags' },
        { $sortByCount: '$skillTags' },
        { $limit: 6 },
      ]),
      User.countDocuments({ lastActiveAt: { $gte: dayAgo } }),
      DocumentTracking.estimatedDocumentCount(),
      AuditLog.find()
        .select('entityType action description createdAt createdBy')
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
    ]);

    const value = (index, fallback) => (
      results[index].status === 'fulfilled' ? results[index].value : fallback
    );

    const toCountMap = (rows) =>
      (rows || []).reduce((acc, item) => {
        acc[item._id || 'Unknown'] = item.count;
        return acc;
      }, {});

    const activityRows = value(10, []);
    const actorIds = [
      ...new Set(
        activityRows
          .map((item) => item.createdBy)
          .filter(Boolean)
          .map((id) => String(id)),
      ),
    ];
    const actors = actorIds.length
      ? await User.find({ _id: { $in: actorIds } }).select('firstName lastName').lean()
      : [];
    const actorMap = new Map(actors.map((user) => [String(user._id), user]));

    return {
      status: 'success',
      data: {
        period,
        usersByRole: toCountMap(value(0, [])),
        workersByVerification: toCountMap(value(1, [])),
        clientsByStatus: toCountMap(value(2, [])),
        referencesByStatus: toCountMap(value(3, [])),
        timesheetsByStatus: toCountMap(value(4, [])),
        notifications: {
          total: value(5, 0) || 0,
          unread: value(6, 0) || 0,
        },
        topSkills: value(7, []).map((item) => ({ name: item._id, count: item.count })),
        activeToday: value(8, 0),
        documents: value(9, 0),
        recentActivity: activityRows.map((item) => {
          const actor = item.createdBy ? actorMap.get(String(item.createdBy)) : null;
          return {
            id: item._id,
            type: item.entityType || 'Activity',
            action: item.action || '',
            description: item.description || item.action || 'Activity',
            createdAt: item.createdAt,
            actor: [actor?.firstName, actor?.lastName].filter(Boolean).join(' '),
          };
        }),
      },
    };
  });

  res.set('Cache-Control', 'private, max-age=120');
  res.set('X-Admin-Dashboard-Cache', fromCache ? 'HIT' : 'MISS');
  res.status(200).json(payload);
});

module.exports = {
  getDashboardOverview: exports.getDashboardOverview,
  getDashboardKpis: exports.getDashboardKpis,
  getDashboardDetails: exports.getDashboardDetails,
  getUserAnalytics: exports.getUserAnalytics,
  getWorkerPerformanceMetrics: exports.getWorkerPerformanceMetrics,
  getReferenceAnalytics: exports.getReferenceAnalytics,
  getTimesheetAnalytics: exports.getTimesheetAnalytics,
  getSystemHealth: exports.getSystemHealth,
  getRecentActivity: exports.getRecentActivity,
  getNotificationAnalytics: exports.getNotificationAnalytics
};
