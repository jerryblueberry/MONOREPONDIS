const express = require('express');
const {
  updateCertificateStatuses,
  cleanupNotifications,
  healthCheck,
  manualCertificateUpdate,
  getCertificateStats,
  getOtherCertificationsStats,
  updateOtherCertifications,
  getExpiringCertificates,
  getSystemStatus,
  cleanupCloudinaryOrphans,
  runCareRecordReminders,
} = require('../controllers/cron-controller');
const { protect } = require('../middlewares/authMiddleware');

const router = express.Router();

/**
 * Cron Job Routes
 * These routes are designed to be called by external cron services
 * Following industry best practices for secure cron job endpoints
 */

// Public cron job endpoints (secured with Bearer token)
// These are called by external cron services like cron-job.org

/**
 * @route   POST /api/cron/update-certificates
 * @desc    Update certificate statuses for all users
 * @access  Public (secured with Bearer token)
 * @note    This endpoint should be called daily by external cron service
 */
router.post('/update-certificates', updateCertificateStatuses);

/**
 * @route   POST /api/cron/cleanup-notifications
 * @desc    Clean up expired notifications
 * @access  Public (secured with Bearer token)
 * @note    This endpoint should be called weekly by external cron service
 */
router.post('/cleanup-notifications', cleanupNotifications);

/**
 * @route   POST /api/cron/cleanup-cloudinary
 * @desc    Scan DB and delete orphan Cloudinary assets
 * @access  Private (Admin only)
 * @note    Schedule weekly; accepts { folder?, dryRun? }
 */
router.post('/cleanup-cloudinary', protect, cleanupCloudinaryOrphans);

/**
 * @route   GET /api/cron/health
 * @desc    Health check for cron job system
 * @access  Public (secured with Bearer token)
 * @note    This endpoint can be used to monitor cron job system health
 */
router.get('/health', healthCheck);

/**
 * @route   POST /api/cron/care-record-reminders
 * @desc    Missing-note reminders + incident SLA sweep (single-run lock)
 * @access  Public (Bearer CRON_SECRET)
 */
router.post('/care-record-reminders', runCareRecordReminders);

const documentExpiryController = require('../controllers/document-expiry-controller');

/**
 * @route   POST /api/cron/notification-outbox
 * @desc    Process Mongo email outbox (retries) — no BullMQ
 * @access  Bearer CRON_SECRET
 */
router.post('/notification-outbox', documentExpiryController.processOutboxCron);

const rosteringRoutes = require('./rostering-routes');
router.post('/roster/expire-offers', rosteringRoutes.cronExpireOffers);
router.post('/roster/compliance-recheck', rosteringRoutes.cronComplianceRecheck);
router.post('/roster/reminders', rosteringRoutes.cronReminders);
router.post('/roster/generate-recurring', rosteringRoutes.cronGenerateRecurring);

// Admin-only endpoints (require authentication)

/**
 * @route   POST /api/cron/manual-update-certificates
 * @desc    Manually trigger certificate status update
 * @access  Private (Admin only)
 * @note    This endpoint allows admins to manually trigger certificate updates
 */
router.post('/manual-update-certificates', 
  protect, 
  manualCertificateUpdate
);

/**
 * @route   GET /api/cron/certificate-stats
 * @desc    Get certificate status statistics
 * @access  Private (Admin only)
 * @note    This endpoint provides certificate statistics for admin dashboard
 */
router.get('/certificate-stats', 
  protect, 
  getCertificateStats
);

/**
 * @route   GET /api/cron/other-certifications-stats
 * @desc    Get other certifications statistics
 * @access  Private (Admin only)
 * @note    This endpoint provides other certifications statistics for admin dashboard
 */
router.get('/other-certifications-stats', 
  protect, 
  getOtherCertificationsStats
);

/**
 * @route   POST /api/cron/update-other-certifications
 * @desc    Update other certifications statuses only
 * @access  Public (secured with Bearer token)
 * @note    This endpoint can be called separately to update only other certifications
 */
router.post('/update-other-certifications', updateOtherCertifications);

/**
 * @route   GET /api/cron/expiring-certificates
 * @desc    Get certificates expiring within specified days
 * @access  Private (Admin only)
 * @note    This endpoint provides detailed information about expiring certificates
 */
router.get('/expiring-certificates', 
  protect, 
  getExpiringCertificates
);

/**
 * @route   GET /api/cron/system-status
 * @desc    Get comprehensive system status and configuration
 * @access  Private (Admin only)
 * @note    This endpoint provides detailed system status information
 */
router.get('/system-status', 
  protect, 
  getSystemStatus
);

module.exports = router;
