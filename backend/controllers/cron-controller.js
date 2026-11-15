const asyncHandler = require('express-async-handler');
const CertificateStatusService = require('../services/certificateStatusService');
const NotificationService = require('../services/notificationService');
const { deleteOrphanAssets } = require('../services/cloudinaryCleanupService');
const { invalidateAdminCloudinaryDocsCache } = require('../utils/adminCloudinaryDocsCache');
const { logger } = require('../config/logger');
const { getAnonymizedIPForLogging } = require('../utils/ipAnonymizer');
const AppError = require('../utils/appError');

/**
 * Cron Job Controller - Handles automated tasks
 * Following industry best practices for secure cron job endpoints
 */

/**
 * Update certificate statuses - Main cron job endpoint
 * This endpoint should be called by external cron service (like cron-job.org)
 * Enhanced with comprehensive logging and better error handling
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const updateCertificateStatuses = asyncHandler(async (req, res) => {
    const startTime = Date.now();
    const requestId = `cron-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    try {
      // Enhanced authentication verification
      const authHeader = req.headers.authorization;
      const cronSecret = process.env.CRON_SECRET || 'your-secure-cron-secret';
      
      if (!authHeader || authHeader !== `Bearer ${cronSecret}`) {
        logger.warn('🚫 Unauthorized cron job attempt detected', {
          requestId,
          ip: getAnonymizedIPForLogging(req.ip),
          userAgent: req.get('User-Agent'),
          timestamp: new Date().toISOString(),
          endpoint: '/api/cron/update-certificates'
        });
        throw new AppError('Unauthorized access - Invalid or missing authentication token', 401);
      }

      // Log successful authentication and start
      logger.info('🔐 Cron job authentication successful - Starting certificate status update', {
        requestId,
        timestamp: new Date().toISOString(),
        source: req.get('User-Agent') || 'Unknown',
        endpoint: '/api/cron/update-certificates',
        environment: process.env.NODE_ENV || 'development'
      });

      // Execute the certificate status update
      const result = await CertificateStatusService.updateAllCertificateStatuses();
      const executionTime = Date.now() - startTime;

      // Enhanced success logging with detailed metrics
      logger.info('✅ Certificate status update cron job completed successfully', {
        requestId,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        results: {
          totalProcessed: result.data.totalProcessed,
          updatedToExpiringSoon: result.data.updatedToExpiringSoon,
          updatedToExpired: result.data.updatedToExpired,
          notificationsSent: result.data.notificationsSent,
          errorsCount: result.data.errors.length,
          certificationTypes: result.data.certificationTypes
        }
      });

      // Console output for better visibility
      console.log('\n🎉 CERTIFICATE STATUS UPDATE COMPLETED');
      console.log('=====================================');
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`📊 Total Processed: ${result.data.totalProcessed}`);
      console.log(`⚠️  Updated to Expiring Soon: ${result.data.updatedToExpiringSoon}`);
      console.log(`❌ Updated to Expired: ${result.data.updatedToExpired}`);
      console.log(`📧 Notifications Sent: ${result.data.notificationsSent}`);
      console.log(`🔴 Errors: ${result.data.errors.length}`);
      console.log(`📋 Regular Certifications: ${result.data.certificationTypes.certifications.processed} processed, ${result.data.certificationTypes.certifications.updated} updated`);
      console.log(`📄 Other Certifications: ${result.data.certificationTypes.otherCertifications.processed} processed, ${result.data.certificationTypes.otherCertifications.updated} updated`);
      console.log('=====================================\n');

      res.status(200).json({
        success: true,
        message: 'Certificate status update completed successfully',
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        data: result.data
      });

    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // Enhanced error logging
      logger.error('💥 Certificate status update cron job failed', {
        requestId,
        error: error.message,
        stack: error.stack,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        endpoint: '/api/cron/update-certificates'
      });

      // Console error output
      console.log('\n❌ CERTIFICATE STATUS UPDATE FAILED');
      console.log('==================================');
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`🔴 Error: ${error.message}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('==================================\n');
      
      res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || 'Certificate status update failed',
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  });

/**
 * Clean up expired notifications - Secondary cron job endpoint
 * Enhanced with comprehensive logging and better error handling
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const cleanupNotifications = asyncHandler(async (req, res) => {
    const startTime = Date.now();
    const requestId = `cleanup-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    try {
      // Enhanced authentication verification
      const authHeader = req.headers.authorization;
      const cronSecret = process.env.CRON_SECRET || 'your-secure-cron-secret';
      
      if (!authHeader || authHeader !== `Bearer ${cronSecret}`) {
        logger.warn('🚫 Unauthorized notification cleanup attempt detected', {
          requestId,
          ip: getAnonymizedIPForLogging(req.ip),
          userAgent: req.get('User-Agent'),
          timestamp: new Date().toISOString(),
          endpoint: '/api/cron/cleanup-notifications'
        });
        throw new AppError('Unauthorized access - Invalid or missing authentication token', 401);
      }

      // Log successful authentication and start
      logger.info('🔐 Notification cleanup authentication successful - Starting cleanup process', {
        requestId,
        timestamp: new Date().toISOString(),
        source: req.get('User-Agent') || 'Unknown',
        endpoint: '/api/cron/cleanup-notifications',
        environment: process.env.NODE_ENV || 'development'
      });

      // Execute the notification cleanup
      const result = await NotificationService.cleanupExpiredNotifications();
      const executionTime = Date.now() - startTime;

      // Enhanced success logging
      logger.info('✅ Notification cleanup cron job completed successfully', {
        requestId,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        deletedCount: result.data?.deletedCount || 0
      });

      // Console output for better visibility
      console.log('\n🧹 NOTIFICATION CLEANUP COMPLETED');
      console.log('=================================');
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`🗑️  Notifications Deleted: ${result.data?.deletedCount || 0}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('=================================\n');

      res.status(200).json({
        success: true,
        message: 'Notification cleanup completed successfully',
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        data: result.data
      });

    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // Enhanced error logging
      logger.error('💥 Notification cleanup cron job failed', {
        requestId,
        error: error.message,
        stack: error.stack,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        endpoint: '/api/cron/cleanup-notifications'
      });

      // Console error output
      console.log('\n❌ NOTIFICATION CLEANUP FAILED');
      console.log('==============================');
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`🔴 Error: ${error.message}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('==============================\n');
      
      res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || 'Notification cleanup failed',
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  });

/**
 * Cleanup Cloudinary orphans - scans DB and deletes unused assets
 * Private (Admin only)
 */
const cleanupCloudinaryOrphans = asyncHandler(async (req, res) => {
    const startTime = Date.now();
    const requestId = `cloudinary-cleanup-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    try {
      // Requires admin authentication
      if (!req.user || req.user.role !== 'admin') {
        logger.warn('🚫 Non-admin user attempted Cloudinary cleanup', {
          requestId,
          userId: req.user?._id,
          userRole: req.user?.role,
          ip: getAnonymizedIPForLogging(req.ip),
          timestamp: new Date().toISOString(),
          endpoint: '/api/cron/cleanup-cloudinary'
        });
        throw new AppError('Admin access required - Only administrators can clean up Cloudinary assets', 403);
      }

      const folder = req.body?.folder || process.env.CLOUDINARY_CERTS_FOLDER || 'aecus-care/certifications';
      const dryRun = Boolean(req.body?.dryRun);

      logger.info('🔐 Cloudinary cleanup authorized - Starting cleanup', {
        requestId,
        adminId: req.user._id,
        adminName: `${req.user.firstName} ${req.user.lastName}`,
        timestamp: new Date().toISOString(),
        source: req.get('User-Agent') || 'Unknown',
        endpoint: '/api/cron/cleanup-cloudinary',
        environment: process.env.NODE_ENV || 'development',
        folder,
        dryRun
      });

      const result = await deleteOrphanAssets({ folder, dryRun });
      if (!dryRun) {
        invalidateAdminCloudinaryDocsCache();
      }
      const executionTime = Date.now() - startTime;

      logger.info('✅ Cloudinary cleanup completed', {
        requestId,
        adminId: req.user._id,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        summary: result.data
      });

      console.log('\n🧹 CLOUDINARY CLEANUP COMPLETED');
      console.log('================================');
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`📁 Folder: ${folder}`);
      console.log(`🧪 Dry Run: ${dryRun}`);
      console.log(`☁️  Cloud Assets: ${result.data.counts.cloud}`);
      console.log(`✅ Used (kept): ${result.data.counts.used}`);
      console.log(`🗑️  Orphans Found: ${result.data.counts.orphans}`);
      console.log(`❌ Deleted: ${result.data.counts.deleted}`);
      console.log(`⚠️  Failed: ${result.data.counts.failed}`);
      console.log('================================\n');

      res.status(200).json({
        success: true,
        message: 'Cloudinary orphan cleanup completed',
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        triggeredBy: {
          adminId: req.user._id,
          adminName: `${req.user.firstName} ${req.user.lastName}`,
          adminEmail: req.user.email
        },
        data: result.data
      });

    } catch (error) {
      const executionTime = Date.now() - startTime;

      logger.error('💥 Cloudinary cleanup failed', {
        requestId,
        adminId: req.user?._id,
        error: error.message,
        stack: error.stack,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        endpoint: '/api/cron/cleanup-cloudinary'
      });

      console.log('\n❌ CLOUDINARY CLEANUP FAILED');
      console.log('============================');
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`🔴 Error: ${error.message}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('============================\n');

      res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || 'Cloudinary orphan cleanup failed',
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        triggeredBy: req.user ? {
          adminId: req.user._id,
          adminName: `${req.user.firstName} ${req.user.lastName}`
        } : null,
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  });

/**
 * Health check endpoint for cron jobs
 * Enhanced with comprehensive system status and better logging
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const healthCheck = asyncHandler(async (req, res) => {
    const startTime = Date.now();
    const requestId = `health-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    try {
      // Enhanced authentication verification
      const authHeader = req.headers.authorization;
      const cronSecret = process.env.CRON_SECRET || 'your-secure-cron-secret';
      
      if (!authHeader || authHeader !== `Bearer ${cronSecret}`) {
        logger.warn('🚫 Unauthorized health check attempt detected', {
          requestId,
          ip: getAnonymizedIPForLogging(req.ip),
          userAgent: req.get('User-Agent'),
          timestamp: new Date().toISOString(),
          endpoint: '/api/cron/health'
        });
        throw new AppError('Unauthorized access - Invalid or missing authentication token', 401);
      }

      // Log successful authentication and start
      logger.info('🔐 Health check authentication successful - Starting system health check', {
        requestId,
        timestamp: new Date().toISOString(),
        source: req.get('User-Agent') || 'Unknown',
        endpoint: '/api/cron/health',
        environment: process.env.NODE_ENV || 'development'
      });

      // Get comprehensive system stats
      const certificateStats = await CertificateStatusService.getCertificateStatusStats();
      const expiringCertificates = await CertificateStatusService.getExpiringCertificates(30);
      const executionTime = Date.now() - startTime;

      // Enhanced health check data
      const healthData = {
        systemStatus: 'operational',
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        certificateStats: certificateStats.data,
        expiringCertificates: {
          total: expiringCertificates.data.total,
          within7Days: expiringCertificates.data.summary?.expiringWithin7Days || 0,
          within30Days: expiringCertificates.data.summary?.expiringWithin30Days || 0,
          byType: expiringCertificates.data.byType
        },
        systemInfo: {
          nodeVersion: process.version,
          environment: process.env.NODE_ENV || 'development',
          uptime: process.uptime(),
          memoryUsage: process.memoryUsage()
        }
      };

      // Enhanced success logging
      logger.info('✅ Cron job system health check completed successfully', {
        requestId,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        systemStatus: 'operational',
        totalCertificates: healthData.certificateStats.combined?.total || 0,
        expiringCertificates: healthData.expiringCertificates.total
      });

      // Console output for better visibility
      console.log('\n💚 CRON SYSTEM HEALTH CHECK');
      console.log('============================');
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`🟢 System Status: ${healthData.systemStatus}`);
      console.log(`📊 Total Certificates: ${healthData.certificateStats.combined?.total || 0}`);
      console.log(`⚠️  Expiring Certificates: ${healthData.expiringCertificates.total}`);
      console.log(`   - Within 7 days: ${healthData.expiringCertificates.within7Days}`);
      console.log(`   - Within 30 days: ${healthData.expiringCertificates.within30Days}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('============================\n');

      res.status(200).json({
        success: true,
        message: 'Cron job system is healthy',
        requestId,
        data: healthData
      });

    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // Enhanced error logging
      logger.error('💥 Cron job health check failed', {
        requestId,
        error: error.message,
        stack: error.stack,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        endpoint: '/api/cron/health'
      });

      // Console error output
      console.log('\n❌ CRON SYSTEM HEALTH CHECK FAILED');
      console.log('===================================');
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`🔴 Error: ${error.message}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('===================================\n');
      
      res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || 'Health check failed',
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        systemStatus: 'unhealthy',
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  });

/**
 * Manual trigger for certificate status update (for testing/admin use)
 * Enhanced with comprehensive logging and better error handling
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const manualCertificateUpdate = asyncHandler(async (req, res) => {
    const startTime = Date.now();
    const requestId = `manual-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    try {
      // This endpoint requires admin authentication
      if (!req.user || req.user.role !== 'admin') {
        logger.warn('🚫 Non-admin user attempted manual certificate update', {
          requestId,
          userId: req.user?._id,
          userRole: req.user?.role,
          ip: getAnonymizedIPForLogging(req.ip),
          timestamp: new Date().toISOString(),
          endpoint: '/api/cron/manual-update-certificates'
        });
        throw new AppError('Admin access required - Only administrators can trigger manual updates', 403);
      }

      // Enhanced admin logging
      logger.info('🔐 Manual certificate status update triggered by admin', {
        requestId,
        adminId: req.user._id,
        adminName: `${req.user.firstName} ${req.user.lastName}`,
        adminEmail: req.user.email,
        timestamp: new Date().toISOString(),
        endpoint: '/api/cron/manual-update-certificates',
        environment: process.env.NODE_ENV || 'development'
      });

      // Execute the certificate status update
      const result = await CertificateStatusService.updateAllCertificateStatuses();
      const executionTime = Date.now() - startTime;

      // Enhanced success logging
      logger.info('✅ Manual certificate status update completed successfully', {
        requestId,
        adminId: req.user._id,
        adminName: `${req.user.firstName} ${req.user.lastName}`,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        results: {
          totalProcessed: result.data.totalProcessed,
          updatedToExpiringSoon: result.data.updatedToExpiringSoon,
          updatedToExpired: result.data.updatedToExpired,
          notificationsSent: result.data.notificationsSent,
          errorsCount: result.data.errors.length,
          certificationTypes: result.data.certificationTypes
        }
      });

      // Console output for better visibility
      console.log('\n👨‍💼 MANUAL CERTIFICATE UPDATE COMPLETED');
      console.log('=====================================');
      console.log(`👤 Triggered by: ${req.user.firstName} ${req.user.lastName} (${req.user.email})`);
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`📊 Total Processed: ${result.data.totalProcessed}`);
      console.log(`⚠️  Updated to Expiring Soon: ${result.data.updatedToExpiringSoon}`);
      console.log(`❌ Updated to Expired: ${result.data.updatedToExpired}`);
      console.log(`📧 Notifications Sent: ${result.data.notificationsSent}`);
      console.log(`🔴 Errors: ${result.data.errors.length}`);
      console.log(`📋 Regular Certifications: ${result.data.certificationTypes.certifications.processed} processed, ${result.data.certificationTypes.certifications.updated} updated`);
      console.log(`📄 Other Certifications: ${result.data.certificationTypes.otherCertifications.processed} processed, ${result.data.certificationTypes.otherCertifications.updated} updated`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('=====================================\n');

      res.status(200).json({
        success: true,
        message: 'Manual certificate status update completed successfully',
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        triggeredBy: {
          adminId: req.user._id,
          adminName: `${req.user.firstName} ${req.user.lastName}`,
          adminEmail: req.user.email
        },
        data: result.data
      });

    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // Enhanced error logging
      logger.error('💥 Manual certificate status update failed', {
        requestId,
        adminId: req.user?._id,
        adminName: req.user ? `${req.user.firstName} ${req.user.lastName}` : 'Unknown',
        error: error.message,
        stack: error.stack,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        endpoint: '/api/cron/manual-update-certificates'
      });

      // Console error output
      console.log('\n❌ MANUAL CERTIFICATE UPDATE FAILED');
      console.log('===================================');
      console.log(`👤 Triggered by: ${req.user ? `${req.user.firstName} ${req.user.lastName}` : 'Unknown'}`);
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`🔴 Error: ${error.message}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('===================================\n');
      
      res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || 'Manual certificate status update failed',
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        triggeredBy: req.user ? {
          adminId: req.user._id,
          adminName: `${req.user.firstName} ${req.user.lastName}`
        } : null,
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  });

/**
 * Get certificate status statistics (admin endpoint)
 * Enhanced with comprehensive logging and better error handling
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getCertificateStats = asyncHandler(async (req, res) => {
    const startTime = Date.now();
    const requestId = `stats-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    try {
      // This endpoint requires admin authentication
      if (!req.user || req.user.role !== 'admin') {
        logger.warn('🚫 Non-admin user attempted to access certificate statistics', {
          requestId,
          userId: req.user?._id,
          userRole: req.user?.role,
          ip: getAnonymizedIPForLogging(req.ip),
          timestamp: new Date().toISOString(),
          endpoint: '/api/cron/certificate-stats'
        });
        throw new AppError('Admin access required - Only administrators can view certificate statistics', 403);
      }

      // Enhanced admin logging
      logger.info('🔐 Certificate statistics request by admin', {
        requestId,
        adminId: req.user._id,
        adminName: `${req.user.firstName} ${req.user.lastName}`,
        adminEmail: req.user.email,
        timestamp: new Date().toISOString(),
        endpoint: '/api/cron/certificate-stats',
        environment: process.env.NODE_ENV || 'development'
      });

      // Get comprehensive statistics
      const stats = await CertificateStatusService.getCertificateStatusStats();
      const expiringCertificates = await CertificateStatusService.getExpiringCertificates(30);
      const executionTime = Date.now() - startTime;

      // Enhanced success logging
      logger.info('✅ Certificate statistics retrieved successfully', {
        requestId,
        adminId: req.user._id,
        adminName: `${req.user.firstName} ${req.user.lastName}`,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        totalCertificates: stats.data.combined?.total || 0,
        expiringCertificates: expiringCertificates.data.total
      });

      // Console output for better visibility
      console.log('\n📊 CERTIFICATE STATISTICS RETRIEVED');
      console.log('===================================');
      console.log(`👤 Requested by: ${req.user.firstName} ${req.user.lastName} (${req.user.email})`);
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`📊 Total Certificates: ${stats.data.combined?.total || 0}`);
      console.log(`   - Regular: ${stats.data.certifications?.total || 0}`);
      console.log(`   - Other: ${stats.data.otherCertifications?.total || 0}`);
      console.log(`⚠️  Expiring Certificates: ${expiringCertificates.data.total}`);
      console.log(`   - Within 7 days: ${expiringCertificates.data.summary?.expiringWithin7Days || 0}`);
      console.log(`   - Within 30 days: ${expiringCertificates.data.summary?.expiringWithin30Days || 0}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('===================================\n');

      res.status(200).json({
        success: true,
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        requestedBy: {
          adminId: req.user._id,
          adminName: `${req.user.firstName} ${req.user.lastName}`,
          adminEmail: req.user.email
        },
        data: {
          statusStats: stats.data,
          expiringCertificates: expiringCertificates.data
        }
      });

    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // Enhanced error logging
      logger.error('💥 Error getting certificate statistics', {
        requestId,
        adminId: req.user?._id,
        adminName: req.user ? `${req.user.firstName} ${req.user.lastName}` : 'Unknown',
        error: error.message,
        stack: error.stack,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        endpoint: '/api/cron/certificate-stats'
      });

      // Console error output
      console.log('\n❌ CERTIFICATE STATISTICS REQUEST FAILED');
      console.log('========================================');
      console.log(`👤 Requested by: ${req.user ? `${req.user.firstName} ${req.user.lastName}` : 'Unknown'}`);
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`🔴 Error: ${error.message}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('========================================\n');
      
      res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || 'Failed to get certificate statistics',
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        requestedBy: req.user ? {
          adminId: req.user._id,
          adminName: `${req.user.firstName} ${req.user.lastName}`
        } : null,
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  });

/**
 * Get other certifications statistics (admin endpoint)
 * Enhanced with comprehensive logging and better error handling
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getOtherCertificationsStats = asyncHandler(async (req, res) => {
    const startTime = Date.now();
    const requestId = `other-stats-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    try {
      // This endpoint requires admin authentication
      if (!req.user || req.user.role !== 'admin') {
        logger.warn('🚫 Non-admin user attempted to access other certifications statistics', {
          requestId,
          userId: req.user?._id,
          userRole: req.user?.role,
          ip: getAnonymizedIPForLogging(req.ip),
          timestamp: new Date().toISOString(),
          endpoint: '/api/cron/other-certifications-stats'
        });
        throw new AppError('Admin access required - Only administrators can view other certifications statistics', 403);
      }

      // Enhanced admin logging
      logger.info('🔐 Other certifications statistics request by admin', {
        requestId,
        adminId: req.user._id,
        adminName: `${req.user.firstName} ${req.user.lastName}`,
        adminEmail: req.user.email,
        timestamp: new Date().toISOString(),
        endpoint: '/api/cron/other-certifications-stats',
        environment: process.env.NODE_ENV || 'development'
      });

      // Get other certifications statistics
      const stats = await CertificateStatusService.getOtherCertificationsStats();
      const executionTime = Date.now() - startTime;

      // Enhanced success logging
      logger.info('✅ Other certifications statistics retrieved successfully', {
        requestId,
        adminId: req.user._id,
        adminName: `${req.user.firstName} ${req.user.lastName}`,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        totalOtherCertifications: stats.data?.total || 0
      });

      // Console output for better visibility
      console.log('\n📄 OTHER CERTIFICATIONS STATISTICS RETRIEVED');
      console.log('==========================================');
      console.log(`👤 Requested by: ${req.user.firstName} ${req.user.lastName} (${req.user.email})`);
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`📊 Total Other Certifications: ${stats.data?.total || 0}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('==========================================\n');

      res.status(200).json({
        success: true,
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        requestedBy: {
          adminId: req.user._id,
          adminName: `${req.user.firstName} ${req.user.lastName}`,
          adminEmail: req.user.email
        },
        data: stats.data
      });

    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // Enhanced error logging
      logger.error('💥 Error getting other certifications statistics', {
        requestId,
        adminId: req.user?._id,
        adminName: req.user ? `${req.user.firstName} ${req.user.lastName}` : 'Unknown',
        error: error.message,
        stack: error.stack,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        endpoint: '/api/cron/other-certifications-stats'
      });

      // Console error output
      console.log('\n❌ OTHER CERTIFICATIONS STATISTICS REQUEST FAILED');
      console.log('===============================================');
      console.log(`👤 Requested by: ${req.user ? `${req.user.firstName} ${req.user.lastName}` : 'Unknown'}`);
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`🔴 Error: ${error.message}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('===============================================\n');
      
      res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || 'Failed to get other certifications statistics',
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        requestedBy: req.user ? {
          adminId: req.user._id,
          adminName: `${req.user.firstName} ${req.user.lastName}`
        } : null,
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  });

/**
 * Update other certifications statuses only
 * Enhanced with comprehensive logging and better error handling
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const updateOtherCertifications = asyncHandler(async (req, res) => {
    const startTime = Date.now();
    const requestId = `other-update-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    try {
      // Enhanced authentication verification
      const authHeader = req.headers.authorization;
      const cronSecret = process.env.CRON_SECRET || 'your-secure-cron-secret';
      
      if (!authHeader || authHeader !== `Bearer ${cronSecret}`) {
        logger.warn('🚫 Unauthorized other certifications update attempt detected', {
          requestId,
          ip: getAnonymizedIPForLogging(req.ip),
          userAgent: req.get('User-Agent'),
          timestamp: new Date().toISOString(),
          endpoint: '/api/cron/update-other-certifications'
        });
        throw new AppError('Unauthorized access - Invalid or missing authentication token', 401);
      }

      // Log successful authentication and start
      logger.info('🔐 Other certifications update authentication successful - Starting update process', {
        requestId,
        timestamp: new Date().toISOString(),
        source: req.get('User-Agent') || 'Unknown',
        endpoint: '/api/cron/update-other-certifications',
        environment: process.env.NODE_ENV || 'development'
      });

      // Execute the other certifications update
      const result = await CertificateStatusService.updateOtherCertifications();
      const executionTime = Date.now() - startTime;

      // Enhanced success logging with detailed metrics
      logger.info('✅ Other certifications update completed successfully', {
        requestId,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        results: {
          totalProcessed: result.data.totalProcessed,
          updatedToExpiringSoon: result.data.updatedToExpiringSoon,
          updatedToExpired: result.data.updatedToExpired,
          notificationsSent: result.data.notificationsSent,
          errorsCount: result.data.errors.length
        }
      });

      // Console output for better visibility
      console.log('\n📄 OTHER CERTIFICATIONS UPDATE COMPLETED');
      console.log('=======================================');
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`📊 Total Processed: ${result.data.totalProcessed}`);
      console.log(`⚠️  Updated to Expiring Soon: ${result.data.updatedToExpiringSoon}`);
      console.log(`❌ Updated to Expired: ${result.data.updatedToExpired}`);
      console.log(`📧 Notifications Sent: ${result.data.notificationsSent}`);
      console.log(`🔴 Errors: ${result.data.errors.length}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('=======================================\n');

      res.status(200).json({
        success: true,
        message: 'Other certifications update completed successfully',
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        data: result.data
      });

    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // Enhanced error logging
      logger.error('💥 Other certifications update failed', {
        requestId,
        error: error.message,
        stack: error.stack,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        endpoint: '/api/cron/update-other-certifications'
      });

      // Console error output
      console.log('\n❌ OTHER CERTIFICATIONS UPDATE FAILED');
      console.log('====================================');
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`🔴 Error: ${error.message}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('====================================\n');
      
      res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || 'Other certifications update failed',
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  });

/**
 * Get expiring certificates (admin endpoint)
 * Enhanced with comprehensive logging and better error handling
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getExpiringCertificates = asyncHandler(async (req, res) => {
    const startTime = Date.now();
    const requestId = `expiring-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    try {
      // This endpoint requires admin authentication
      if (!req.user || req.user.role !== 'admin') {
        logger.warn('🚫 Non-admin user attempted to access expiring certificates', {
          requestId,
          userId: req.user?._id,
          userRole: req.user?.role,
          ip: getAnonymizedIPForLogging(req.ip),
          timestamp: new Date().toISOString(),
          endpoint: '/api/cron/expiring-certificates'
        });
        throw new AppError('Admin access required - Only administrators can view expiring certificates', 403);
      }

      // Get days parameter from query
      const days = parseInt(req.query.days) || 30;

      // Enhanced admin logging
      logger.info('🔐 Expiring certificates request by admin', {
        requestId,
        adminId: req.user._id,
        adminName: `${req.user.firstName} ${req.user.lastName}`,
        adminEmail: req.user.email,
        days,
        timestamp: new Date().toISOString(),
        endpoint: '/api/cron/expiring-certificates',
        environment: process.env.NODE_ENV || 'development'
      });

      // Get expiring certificates
      const expiringCertificates = await CertificateStatusService.getExpiringCertificates(days);
      const executionTime = Date.now() - startTime;

      // Enhanced success logging
      logger.info('✅ Expiring certificates retrieved successfully', {
        requestId,
        adminId: req.user._id,
        adminName: `${req.user.firstName} ${req.user.lastName}`,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        days,
        totalExpiring: expiringCertificates.data.total
      });

      // Console output for better visibility
      console.log('\n⚠️  EXPIRING CERTIFICATES RETRIEVED');
      console.log('===================================');
      console.log(`👤 Requested by: ${req.user.firstName} ${req.user.lastName} (${req.user.email})`);
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`📅 Days Checked: ${days}`);
      console.log(`📊 Total Expiring: ${expiringCertificates.data.total}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('===================================\n');

      res.status(200).json({
        success: true,
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        requestedBy: {
          adminId: req.user._id,
          adminName: `${req.user.firstName} ${req.user.lastName}`,
          adminEmail: req.user.email
        },
        data: expiringCertificates.data
      });

    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // Enhanced error logging
      logger.error('💥 Error getting expiring certificates', {
        requestId,
        adminId: req.user?._id,
        adminName: req.user ? `${req.user.firstName} ${req.user.lastName}` : 'Unknown',
        error: error.message,
        stack: error.stack,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        endpoint: '/api/cron/expiring-certificates'
      });

      // Console error output
      console.log('\n❌ EXPIRING CERTIFICATES REQUEST FAILED');
      console.log('======================================');
      console.log(`👤 Requested by: ${req.user ? `${req.user.firstName} ${req.user.lastName}` : 'Unknown'}`);
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`🔴 Error: ${error.message}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('======================================\n');
      
      res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || 'Failed to get expiring certificates',
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        requestedBy: req.user ? {
          adminId: req.user._id,
          adminName: `${req.user.firstName} ${req.user.lastName}`
        } : null,
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  });

/**
 * Get comprehensive system status (admin endpoint)
 * Enhanced with comprehensive logging and better error handling
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getSystemStatus = asyncHandler(async (req, res) => {
    const startTime = Date.now();
    const requestId = `system-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    try {
      // This endpoint requires admin authentication
      if (!req.user || req.user.role !== 'admin') {
        logger.warn('🚫 Non-admin user attempted to access system status', {
          requestId,
          userId: req.user?._id,
          userRole: req.user?.role,
          ip: getAnonymizedIPForLogging(req.ip),
          timestamp: new Date().toISOString(),
          endpoint: '/api/cron/system-status'
        });
        throw new AppError('Admin access required - Only administrators can view system status', 403);
      }

      // Enhanced admin logging
      logger.info('🔐 System status request by admin', {
        requestId,
        adminId: req.user._id,
        adminName: `${req.user.firstName} ${req.user.lastName}`,
        adminEmail: req.user.email,
        timestamp: new Date().toISOString(),
        endpoint: '/api/cron/system-status',
        environment: process.env.NODE_ENV || 'development'
      });

      // Get comprehensive system status
      const { getCronJobStatus } = require('../config/cronConfig');
      const systemStatus = getCronJobStatus();
      const certificateStats = await CertificateStatusService.getCertificateStatusStats();
      const expiringCertificates = await CertificateStatusService.getExpiringCertificates(30);
      const executionTime = Date.now() - startTime;

      // Enhanced success logging
      logger.info('✅ System status retrieved successfully', {
        requestId,
        adminId: req.user._id,
        adminName: `${req.user.firstName} ${req.user.lastName}`,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        systemStatus: systemStatus.status
      });

      // Console output for better visibility
      console.log('\n🔧 SYSTEM STATUS RETRIEVED');
      console.log('==========================');
      console.log(`👤 Requested by: ${req.user.firstName} ${req.user.lastName} (${req.user.email})`);
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`🟢 System Status: ${systemStatus.status}`);
      console.log(`📊 Total Certificates: ${certificateStats.data.combined?.total || 0}`);
      console.log(`⚠️  Expiring Certificates: ${expiringCertificates.data.total}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('==========================\n');

      res.status(200).json({
        success: true,
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        requestedBy: {
          adminId: req.user._id,
          adminName: `${req.user.firstName} ${req.user.lastName}`,
          adminEmail: req.user.email
        },
        data: {
          systemStatus,
          certificateStats: certificateStats.data,
          expiringCertificates: expiringCertificates.data,
          systemInfo: {
            nodeVersion: process.version,
            environment: process.env.NODE_ENV || 'development',
            uptime: process.uptime(),
            memoryUsage: process.memoryUsage()
          }
        }
      });

    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // Enhanced error logging
      logger.error('💥 Error getting system status', {
        requestId,
        adminId: req.user?._id,
        adminName: req.user ? `${req.user.firstName} ${req.user.lastName}` : 'Unknown',
        error: error.message,
        stack: error.stack,
        executionTime: `${executionTime}ms`,
        timestamp: new Date().toISOString(),
        endpoint: '/api/cron/system-status'
      });

      // Console error output
      console.log('\n❌ SYSTEM STATUS REQUEST FAILED');
      console.log('===============================');
      console.log(`👤 Requested by: ${req.user ? `${req.user.firstName} ${req.user.lastName}` : 'Unknown'}`);
      console.log(`⏱️  Execution Time: ${executionTime}ms`);
      console.log(`🔴 Error: ${error.message}`);
      console.log(`📝 Request ID: ${requestId}`);
      console.log('===============================\n');
      
      res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || 'Failed to get system status',
        requestId,
        timestamp: new Date().toISOString(),
        executionTime: `${executionTime}ms`,
        requestedBy: req.user ? {
          adminId: req.user._id,
          adminName: `${req.user.firstName} ${req.user.lastName}`
        } : null,
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  });

const runCareRecordReminders = asyncHandler(async (req, res) => {
  const cronSecret = process.env.CRON_SECRET || 'your-secure-cron-secret';
  const authHeader = req.headers.authorization;
  if (!authHeader || authHeader !== `Bearer ${cronSecret}`) {
    throw new AppError('Unauthorized access - Invalid or missing authentication token', 401);
  }
  const reminder = require('../services/careRecordReminderService');
  const incident = require('../services/incidentEscalationService');
  const missingNotes = await reminder.runMissingNoteReminders();
  const incidents = await incident.runIncidentSlaSweep();
  res.json({
    success: true,
    message: 'Care-record reminder sweep completed',
    data: { missingNotes, incidents },
  });
});

module.exports = {
  updateCertificateStatuses,
  cleanupNotifications,
  cleanupCloudinaryOrphans,
  healthCheck,
  manualCertificateUpdate,
  getCertificateStats,
  getOtherCertificationsStats,
  updateOtherCertifications,
  getExpiringCertificates,
  getSystemStatus,
  runCareRecordReminders,
};
