const WorkerProfile = require('../models/worker-profile-model');
const CertificationType = require('../models/certification-type-model');
const NotificationService = require('./notificationService');
const { logger } = require('../config/logger');
const { calculateOverallVerificationStatus } = require('../controllers/admin-controller');

/**
 * Certificate Status Service - Handles automatic certificate status updates
 * Following industry best practices for automated status management
 */
class CertificateStatusService {
  /**
   * Update certificate statuses for all users based on expiry dates
   * This is the main method called by the cron job
   * Handles both certifications and otherCertifications
   * @returns {Promise<Object>} Update results
   */
  static async updateAllCertificateStatuses() {
    const startTime = Date.now();
    try {
      logger.info('🚀 Starting certificate status update process...', {
        timestamp: new Date().toISOString(),
        process: 'certificate-status-update'
      });

      // Prefer document-expiry orchestrator (dual-axis status + idempotent notifications)
      try {
        const { runDocumentExpiryJob } = require('./documentExpiryOrchestrator');
        const orchestrated = await runDocumentExpiryJob();
        if (orchestrated?.skipped) {
          logger.warn('Document expiry job skipped (lock)', orchestrated);
        }
        if (orchestrated?.success && orchestrated.data) {
          const data = {
            ...orchestrated.data,
            notificationsSent: orchestrated.data.notificationsQueued || 0,
          };
          const executionTime = Date.now() - startTime;
          logger.info('✅ Certificate/document expiry orchestrator completed', {
            executionTime: `${executionTime}ms`,
            ...data,
          });
          return {
            success: true,
            message: 'Certificate status update completed successfully',
            data,
            executionTime: `${executionTime}ms`,
            timestamp: new Date().toISOString(),
          };
        }
      } catch (orchErr) {
        logger.error('Document expiry orchestrator failed — falling back to legacy updater', {
          error: orchErr.message,
        });
      }
      
      const results = {
        totalProcessed: 0,
        updatedToExpiringSoon: 0,
        updatedToExpired: 0,
        notificationsSent: 0,
        errors: [],
        certificationTypes: {
          certifications: { processed: 0, updated: 0 },
          otherCertifications: { processed: 0, updated: 0 }
        }
      };

      // Get all worker profiles with either certifications or otherCertifications
      const workerProfiles = await WorkerProfile.find({
        $or: [
          { 'certifications.0': { $exists: true } },
          { 'otherCertifications.0': { $exists: true } }
        ]
      }).populate('user', 'firstName lastName email');

      logger.info(`📊 Found ${workerProfiles.length} worker profiles with certifications`, {
        profilesWithCertifications: workerProfiles.filter(p => p.certifications?.length > 0).length,
        profilesWithOtherCertifications: workerProfiles.filter(p => p.otherCertifications?.length > 0).length
      });

      const touchedProfileIds = [];

      // Process each profile
      for (let i = 0; i < workerProfiles.length; i++) {
        const profile = workerProfiles[i];
        try {
          logger.info(`🔄 Processing profile ${i + 1}/${workerProfiles.length} (${profile._id})`, {
            userId: profile.user?._id,
            userName: profile.user ? `${profile.user.firstName} ${profile.user.lastName}` : 'Unknown',
            certificationsCount: profile.certifications?.length || 0,
            otherCertificationsCount: profile.otherCertifications?.length || 0
          });

          const profileResults = await this.updateProfileCertificateStatuses(profile);
          
          results.totalProcessed += profileResults.totalProcessed;
          results.updatedToExpiringSoon += profileResults.updatedToExpiringSoon;
          results.updatedToExpired += profileResults.updatedToExpired;
          results.notificationsSent += profileResults.notificationsSent;
          
          // Update certification type counts
          results.certificationTypes.certifications.processed += profileResults.certificationTypes.certifications.processed;
          results.certificationTypes.certifications.updated += profileResults.certificationTypes.certifications.updated;
          results.certificationTypes.otherCertifications.processed += profileResults.certificationTypes.otherCertifications.processed;
          results.certificationTypes.otherCertifications.updated += profileResults.certificationTypes.otherCertifications.updated;
          
          if (profileResults.errors.length > 0) {
            results.errors.push(...profileResults.errors);
          }

          const certTouch =
            (profileResults.updatedToExpiringSoon || 0) + (profileResults.updatedToExpired || 0) > 0 ||
            (profileResults.certificationTypes.certifications.updated || 0) +
              (profileResults.certificationTypes.otherCertifications.updated || 0) >
              0;
          if (certTouch) {
            touchedProfileIds.push(profile._id);
          }

          logger.info(`✅ Profile ${i + 1} processed successfully`, {
            profileId: profile._id,
            processed: profileResults.totalProcessed,
            updated: profileResults.updatedToExpiringSoon + profileResults.updatedToExpired,
            notificationsSent: profileResults.notificationsSent
          });
        } catch (error) {
          logger.error(`❌ Error processing profile ${profile._id}:`, {
            profileId: profile._id,
            error: error.message,
            stack: error.stack
          });
          results.errors.push({
            profileId: profile._id,
            error: error.message
          });
        }
      }

      let eligibilityRefresh = { refreshed: 0, errors: 0, total: 0 };
      if (touchedProfileIds.length) {
        try {
          const {
            refreshEligibilitySummaries,
          } = require('./workerComplianceEvaluationService');
          eligibilityRefresh = await refreshEligibilitySummaries(touchedProfileIds, {
            concurrency: 4,
          });
          logger.info('♻️ Eligibility summaries refreshed after certificate cron', eligibilityRefresh);
        } catch (refreshError) {
          logger.error('❌ Eligibility summary refresh failed after certificate cron', {
            error: refreshError.message,
          });
          results.errors.push({
            type: 'eligibility_refresh',
            error: refreshError.message,
          });
        }
      }

      try {
        const { invalidateAdminOpsCache } = require('../utils/adminOpsCache');
        invalidateAdminOpsCache('queues');
        invalidateAdminOpsCache('insights');
      } catch {
        /* optional */
      }

      const executionTime = Date.now() - startTime;
      logger.info('🎉 Certificate status update process completed', {
        executionTime: `${executionTime}ms`,
        results: {
          totalProcessed: results.totalProcessed,
          updatedToExpiringSoon: results.updatedToExpiringSoon,
          updatedToExpired: results.updatedToExpired,
          notificationsSent: results.notificationsSent,
          errorsCount: results.errors.length,
          certificationTypes: results.certificationTypes,
          eligibilityRefresh,
        }
      });

      return {
        success: true,
        data: {
          ...results,
          eligibilityRefresh,
          executionTime: `${executionTime}ms`,
          processedAt: new Date().toISOString()
        }
      };

    } catch (error) {
      const executionTime = Date.now() - startTime;
      logger.error('💥 Error in updateAllCertificateStatuses:', {
        error: error.message,
        stack: error.stack,
        executionTime: `${executionTime}ms`
      });
      throw error;
    }
  }

  /**
   * Update certificate statuses for a specific worker profile
   * Handles both certifications and otherCertifications
   * @param {Object} profile - Worker profile document
   * @returns {Promise<Object>} Update results for this profile
   */
  static async updateProfileCertificateStatuses(profile) {
    const results = {
      totalProcessed: 0,
      updatedToExpiringSoon: 0,
      updatedToExpired: 0,
      notificationsSent: 0,
      errors: [],
      certificationTypes: {
        certifications: { processed: 0, updated: 0 },
        otherCertifications: { processed: 0, updated: 0 }
      }
    };

    let hasUpdates = false;
    const updatedCertifications = [];

    // Get all certifications for verification status check
    const allCertifications = [...(profile.certifications || []), ...(profile.otherCertifications || [])];

    // Process regular certifications
    if (profile.certifications && profile.certifications.length > 0) {
      logger.info(`📋 Processing ${profile.certifications.length} regular certifications for profile ${profile._id}`);
      
      for (const certification of profile.certifications) {
        try {
          results.totalProcessed++;
          results.certificationTypes.certifications.processed++;
          
          // Skip if no expiry date
          if (!certification.expiryDate) {
            logger.debug(`⏭️ Skipping certification ${certification._id} - no expiry date`);
            continue;
          }

          const currentStatus = certification.verificationStatus;
          const newStatus = this.calculateCertificateStatus(certification.expiryDate, currentStatus);
          
          // Only update if status has changed
          if (newStatus !== currentStatus) {
            certification.verificationStatus = newStatus;
            certification.verificationDate = new Date();
            
            // Clear rejection reason if status is not Rejected
            if (newStatus !== 'Rejected') {
              certification.rejectionReason = undefined;
            }

            updatedCertifications.push({
              certification,
              oldStatus: currentStatus,
              newStatus,
              type: 'certification'
            });

            hasUpdates = true;
            results.certificationTypes.certifications.updated++;

            // Count updates
            if (newStatus === 'Expiring Soon') {
              results.updatedToExpiringSoon++;
            } else if (newStatus === 'Expired') {
              results.updatedToExpired++;
            }

            logger.info(`🔄 Updated certification ${certification._id}: ${currentStatus} → ${newStatus}`);
          }
        } catch (error) {
          logger.error(`❌ Error processing certification ${certification._id}:`, error);
          results.errors.push({
            certificationId: certification._id,
            type: 'certification',
            error: error.message
          });
        }
      }
    }

    // Process other certifications
    if (profile.otherCertifications && profile.otherCertifications.length > 0) {
      logger.info(`📄 Processing ${profile.otherCertifications.length} other certifications for profile ${profile._id}`);
      
      for (const otherCert of profile.otherCertifications) {
        try {
          results.totalProcessed++;
          results.certificationTypes.otherCertifications.processed++;
          
          // Skip if no expiry date (other certifications might not have expiry dates)
          if (!otherCert.expiryDate) {
            logger.debug(`⏭️ Skipping other certification ${otherCert._id} - no expiry date`);
            continue;
          }

          const currentStatus = otherCert.verificationStatus;
          const newStatus = this.calculateCertificateStatus(otherCert.expiryDate, currentStatus);
          
          // Only update if status has changed
          if (newStatus !== currentStatus) {
            otherCert.verificationStatus = newStatus;
            otherCert.verificationDate = new Date();
            
            // Clear rejection reason if status is not Rejected
            if (newStatus !== 'Rejected') {
              otherCert.rejectionReason = undefined;
            }

            updatedCertifications.push({
              certification: otherCert,
              oldStatus: currentStatus,
              newStatus,
              type: 'otherCertification'
            });

            hasUpdates = true;
            results.certificationTypes.otherCertifications.updated++;

            // Count updates
            if (newStatus === 'Expiring Soon') {
              results.updatedToExpiringSoon++;
            } else if (newStatus === 'Expired') {
              results.updatedToExpired++;
            }

            logger.info(`🔄 Updated other certification ${otherCert._id}: ${currentStatus} → ${newStatus}`);
          }
        } catch (error) {
          logger.error(`❌ Error processing other certification ${otherCert._id}:`, error);
          results.errors.push({
            certificationId: otherCert._id,
            type: 'otherCertification',
            error: error.message
          });
        }
      }
    }

    // Always recalculate overall verification status based on current certificate statuses
    // This ensures profiles are unverified if ANY certificate is not 'Verified'
    // (even if certificate statuses didn't change in this run)
    try {
      const newOverallStatus = calculateOverallVerificationStatus(profile);
      const oldOverallStatus = profile.verificationStatus?.overall || 'Unverified';
      
      // Check if any certificate is not verified
      const hasNonVerifiedCert = allCertifications.some(cert => cert.verificationStatus !== 'Verified');
      
      // Update overall status if it needs to change
      if (newOverallStatus !== oldOverallStatus) {
        profile.verificationStatus.overall = newOverallStatus;
        hasUpdates = true; // Mark as updated so we save the profile
        
        // Send notification for overall verification status change
        try {
          await this.sendOverallVerificationStatusNotification(
            profile.user._id,
            oldOverallStatus,
            newOverallStatus,
            profile.user,
            allCertifications
          );
          results.notificationsSent++;
          logger.info(`📧 Notification sent for overall verification status change: ${oldOverallStatus} → ${newOverallStatus}`);
        } catch (notificationError) {
          logger.error('❌ Error sending overall verification status notification:', notificationError);
          results.errors.push({
            profileId: profile._id,
            type: 'overall_status_notification',
            error: `Notification failed: ${notificationError.message}`
          });
        }
        
        logger.info(`🔄 Updated overall verification status for profile ${profile._id}: ${oldOverallStatus} → ${newOverallStatus}`, {
          profileId: profile._id,
          userId: profile.user?._id,
          reason: 'Certificate status check - any non-verified certificate triggers unverified status'
        });
      }
      
      // If any certificate is not verified, set identityVerified to false
      if (hasNonVerifiedCert && profile.verificationStatus?.identityVerified) {
        profile.verificationStatus.identityVerified = false;
        hasUpdates = true;
        logger.info(`🔄 Set identityVerified to false for profile ${profile._id} due to non-verified certificates`, {
          profileId: profile._id,
          userId: profile.user?._id,
          reason: 'Certificates not verified - identity verification revoked'
        });
      }
      
      // Save profile if there were updates (certificate status changes or overall status change)
      if (hasUpdates) {
        await profile.save();
        logger.info(`💾 Saved profile ${profile._id} with ${updatedCertifications.length} updated certifications`);
        
        // Send notifications for certificate status changes
        for (const update of updatedCertifications) {
          try {
            await this.sendStatusChangeNotification(
              profile.user._id,
              update.certification,
              update.oldStatus,
              update.newStatus,
              profile.user,
              update.type
            );
            results.notificationsSent++;
          } catch (notificationError) {
            logger.error('❌ Error sending notification:', notificationError);
            results.errors.push({
              certificationId: update.certification._id,
              type: update.type,
              error: `Notification failed: ${notificationError.message}`
            });
          }
        }
      } else {
        logger.info(`✅ No updates needed for profile ${profile._id} - all certificates verified`);
      }
    } catch (saveError) {
      logger.error(`❌ Error saving profile ${profile._id}:`, saveError);
      results.errors.push({
        profileId: profile._id,
        error: saveError.message
      });
    }

    return results;
  }

  /**
   * Calculate the appropriate status for a certificate based on expiry date
   * @param {Date} expiryDate - Certificate expiry date
   * @param {string} currentStatus - Current verification status
   * @returns {string} New status
   */
  static calculateCertificateStatus(expiryDate, currentStatus) {
    const now = new Date();
    const thirtyDaysFromNow = new Date(now.getTime() + (30 * 24 * 60 * 60 * 1000));
    const sevenDaysFromNow = new Date(now.getTime() + (7 * 24 * 60 * 60 * 1000));

    // If already expired, keep as expired
    if (expiryDate <= now) {
      return 'Expired';
    }

    // If expiring within 7 days, mark as expiring soon
    if (expiryDate <= sevenDaysFromNow) {
      return 'Expiring Soon';
    }

    // If expiring within 30 days and currently pending, mark as expiring soon
    if (expiryDate <= thirtyDaysFromNow && currentStatus === 'Pending') {
      return 'Expiring Soon';
    }

    // If not expiring soon and currently pending, keep as pending
    if (currentStatus === 'Pending') {
      return 'Pending';
    }

    // For other statuses, don't change unless expired
    return currentStatus;
  }

  /**
   * Send notification for overall verification status change
   * @param {string} userId - User ID
   * @param {string} oldStatus - Previous overall status
   * @param {string} newStatus - New overall status
   * @param {Object} user - User object
   * @param {Array} certifications - All certifications to check
   * @returns {Promise<Object>} Notification result
   */
  static async sendOverallVerificationStatusNotification(userId, oldStatus, newStatus, user, certifications) {
    try {
      let title, message;

      // Get non-verified certifications for context
      const nonVerifiedCerts = certifications.filter(c => c.verificationStatus !== 'Verified');
      const nonVerifiedCount = nonVerifiedCerts.length;

      if (newStatus === 'Unverified') {
        title = 'Profile Verification Status Changed';
        
        // Build a detailed message based on certificate statuses
        const expiredCount = nonVerifiedCerts.filter(c => c.verificationStatus === 'Expired').length;
        const rejectedCount = nonVerifiedCerts.filter(c => c.verificationStatus === 'Rejected').length;
        const pendingCount = nonVerifiedCerts.filter(c => c.verificationStatus === 'Pending').length;
        const expiringCount = nonVerifiedCerts.filter(c => c.verificationStatus === 'Expiring Soon').length;

        let reasons = [];
        if (expiredCount > 0) reasons.push(`${expiredCount} expired`);
        if (rejectedCount > 0) reasons.push(`${rejectedCount} rejected`);
        if (pendingCount > 0) reasons.push(`${pendingCount} pending review`);
        if (expiringCount > 0) reasons.push(`${expiringCount} expiring soon`);

        const reasonText = reasons.length > 0 ? `Reason: ${reasons.join(', ')} certification${nonVerifiedCount > 1 ? 's' : ''}.` : '';

        message = `Your profile verification status has been updated from "${oldStatus}" to "${newStatus}". ${reasonText} Please update your certifications to restore full verification status.`;
      } else if (newStatus === 'Partially Verified') {
        title = 'Profile Partially Verified';
        message = `Your profile verification status has been updated to "${newStatus}". Some features may be limited until full verification is complete.`;
      } else if (newStatus === 'Fully Verified') {
        title = 'Profile Fully Verified';
        message = `Congratulations! Your profile has been fully verified. You now have access to all platform features.`;
      } else {
        title = 'Profile Verification Status Updated';
        message = `Your profile verification status has been updated from "${oldStatus}" to "${newStatus}".`;
      }

      logger.info(`📧 Sending overall verification status notification to user ${userId}`, {
        userId,
        oldStatus,
        newStatus,
        nonVerifiedCertCount: nonVerifiedCount
      });

      return await NotificationService.createNotification({
        recipientId: userId,
        type: 'application-status',
        title,
        message,
        priority: newStatus === 'Unverified' ? 'high' : 'normal',
        relatedResource: {
          resourceType: 'profile',
          resourceId: userId
        }
      });

    } catch (error) {
      logger.error('❌ Error sending overall verification status notification:', {
        userId,
        oldStatus,
        newStatus,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Send notification for certificate status change
   * @param {string} userId - User ID
   * @param {Object} certification - Certification object
   * @param {string} oldStatus - Previous status
   * @param {string} newStatus - New status
   * @param {Object} user - User object
   * @param {string} certificationType - Type of certification ('certification' or 'otherCertification')
   * @returns {Promise<Object>} Notification result
   */
  static async sendStatusChangeNotification(userId, certification, oldStatus, newStatus, user, certificationType = 'certification') {
    try {
      // Get certification title
      let certificationTitle = 'Certification';
      
      if (certificationType === 'certification' && certification.certificationType) {
        try {
          const certType = await CertificationType.findById(certification.certificationType);
          if (certType) {
            certificationTitle = certType.name;
          }
        } catch (error) {
          logger.warn('Could not fetch certification type name:', error);
        }
      } else if (certificationType === 'otherCertification' && certification.certificationTitle) {
        certificationTitle = certification.certificationTitle;
      }

      // Only send notifications for significant status changes
      if (newStatus === 'Expiring Soon' || newStatus === 'Expired') {
        const notificationType = newStatus === 'Expired' ? 'certificate-expiry' : 'certificate-status';
        const title = newStatus === 'Expired' ? 'Certification Expired' : 'Certification Expiring Soon';
        const message = newStatus === 'Expired' 
          ? `Your "${certificationTitle}" certification has expired. Please upload a new valid certification to continue using it for job applications.`
          : `Your "${certificationTitle}" certification is expiring soon. Please update your certification to continue using it for job applications.`;

        logger.info(`📧 Sending ${notificationType} notification to user ${userId}`, {
          userId,
          certificationId: certification._id,
          certificationType,
          certificationTitle,
          oldStatus,
          newStatus
        });

        return await NotificationService.createNotification({
          recipientId: userId,
          type: notificationType,
          title,
          message,
          relatedResource: {
            resourceType: 'profile',
            resourceId: certification._id,
            certificationType
          }
        });
      }

      return { success: true, message: 'No notification needed' };

    } catch (error) {
      logger.error('❌ Error sending status change notification:', {
        userId,
        certificationId: certification._id,
        certificationType,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Get certificate status statistics for both certification types
   * @returns {Promise<Object>} Status statistics
   */
  static async getCertificateStatusStats() {
    try {
      logger.info('📊 Generating certificate status statistics...');

      // Get stats for regular certifications
      const regularCertStats = await WorkerProfile.aggregate([
        { $unwind: '$certifications' },
        {
          $group: {
            _id: '$certifications.verificationStatus',
            count: { $sum: 1 }
          }
        }
      ]);

      // Get stats for other certifications
      const otherCertStats = await WorkerProfile.aggregate([
        { $unwind: '$otherCertifications' },
        {
          $group: {
            _id: '$otherCertifications.verificationStatus',
            count: { $sum: 1 }
          }
        }
      ]);

      const statusCounts = {
        Pending: 0,
        Verified: 0,
        Rejected: 0,
        'Expiring Soon': 0,
        Expired: 0
      };

      const otherCertStatusCounts = {
        Pending: 0,
        Verified: 0,
        Rejected: 0,
        'Expiring Soon': 0,
        Expired: 0
      };

      // Process regular certification stats
      regularCertStats.forEach(stat => {
        statusCounts[stat._id] = stat.count;
      });

      // Process other certification stats
      otherCertStats.forEach(stat => {
        otherCertStatusCounts[stat._id] = stat.count;
      });

      // Calculate totals
      const totalRegularCerts = Object.values(statusCounts).reduce((sum, count) => sum + count, 0);
      const totalOtherCerts = Object.values(otherCertStatusCounts).reduce((sum, count) => sum + count, 0);

      const result = {
        certifications: {
          ...statusCounts,
          total: totalRegularCerts
        },
        otherCertifications: {
          ...otherCertStatusCounts,
          total: totalOtherCerts
        },
        combined: {
          total: totalRegularCerts + totalOtherCerts,
          byType: {
            regular: totalRegularCerts,
            other: totalOtherCerts
          }
        }
      };

      logger.info('📊 Certificate status statistics generated', {
        regularCertifications: totalRegularCerts,
        otherCertifications: totalOtherCerts,
        total: result.combined.total
      });

      return {
        success: true,
        data: result
      };

    } catch (error) {
      logger.error('❌ Error getting certificate status stats:', error);
      throw error;
    }
  }

  /**
   * Get certificates expiring within specified days for both certification types
   * @param {number} days - Number of days to check
   * @returns {Promise<Object>} Expiring certificates
   */
  static async getExpiringCertificates(days = 30) {
    try {
      logger.info(`🔍 Finding certificates expiring within ${days} days...`);
      
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + days);

      // Get expiring regular certifications
      const expiringRegularCerts = await WorkerProfile.aggregate([
        { $unwind: '$certifications' },
        {
          $match: {
            'certifications.expiryDate': {
              $lte: futureDate,
              $gte: new Date()
            },
            'certifications.verificationStatus': { $in: ['Pending', 'Verified'] }
          }
        },
        {
          $lookup: {
            from: 'users',
            localField: 'user',
            foreignField: '_id',
            as: 'userInfo'
          }
        },
        {
          $lookup: {
            from: 'certificationtypes',
            localField: 'certifications.certificationType',
            foreignField: '_id',
            as: 'certificationType'
          }
        },
        {
          $project: {
            userId: '$user',
            userName: { $concat: [{ $arrayElemAt: ['$userInfo.firstName', 0] }, ' ', { $arrayElemAt: ['$userInfo.lastName', 0] }] },
            userEmail: { $arrayElemAt: ['$userInfo.email', 0] },
            certificationId: '$certifications._id',
            certificationTitle: { $arrayElemAt: ['$certificationType.name', 0] },
            expiryDate: '$certifications.expiryDate',
            currentStatus: '$certifications.verificationStatus',
            certificationType: 'regular',
            daysUntilExpiry: {
              $divide: [
                { $subtract: ['$certifications.expiryDate', new Date()] },
                1000 * 60 * 60 * 24
              ]
            }
          }
        },
        { $sort: { expiryDate: 1 } }
      ]);

      // Get expiring other certifications
      const expiringOtherCerts = await WorkerProfile.aggregate([
        { $unwind: '$otherCertifications' },
        {
          $match: {
            'otherCertifications.expiryDate': {
              $lte: futureDate,
              $gte: new Date()
            },
            'otherCertifications.verificationStatus': { $in: ['Pending', 'Verified'] }
          }
        },
        {
          $lookup: {
            from: 'users',
            localField: 'user',
            foreignField: '_id',
            as: 'userInfo'
          }
        },
        {
          $project: {
            userId: '$user',
            userName: { $concat: [{ $arrayElemAt: ['$userInfo.firstName', 0] }, ' ', { $arrayElemAt: ['$userInfo.lastName', 0] }] },
            userEmail: { $arrayElemAt: ['$userInfo.email', 0] },
            certificationId: '$otherCertifications._id',
            certificationTitle: '$otherCertifications.certificationTitle',
            expiryDate: '$otherCertifications.expiryDate',
            currentStatus: '$otherCertifications.verificationStatus',
            certificationType: 'other',
            daysUntilExpiry: {
              $divide: [
                { $subtract: ['$otherCertifications.expiryDate', new Date()] },
                1000 * 60 * 60 * 24
              ]
            }
          }
        },
        { $sort: { expiryDate: 1 } }
      ]);

      // Combine and sort all expiring certificates
      const allExpiringCerts = [...expiringRegularCerts, ...expiringOtherCerts]
        .sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate));

      const result = {
        certificates: allExpiringCerts,
        total: allExpiringCerts.length,
        daysChecked: days,
        byType: {
          regular: expiringRegularCerts.length,
          other: expiringOtherCerts.length
        },
        summary: {
          expiringWithin7Days: allExpiringCerts.filter(cert => cert.daysUntilExpiry <= 7).length,
          expiringWithin30Days: allExpiringCerts.filter(cert => cert.daysUntilExpiry <= 30).length
        }
      };

      logger.info(`🔍 Found ${result.total} certificates expiring within ${days} days`, {
        regular: result.byType.regular,
        other: result.byType.other,
        expiringWithin7Days: result.summary.expiringWithin7Days,
        expiringWithin30Days: result.summary.expiringWithin30Days
      });

      return {
        success: true,
        data: result
      };

    } catch (error) {
      logger.error('❌ Error getting expiring certificates:', error);
      throw error;
    }
  }

  /**
   * Get other certifications statistics only
   * @returns {Promise<Object>} Other certifications statistics
   */
  static async getOtherCertificationsStats() {
    try {
      logger.info('📊 Generating other certifications statistics...');

      // Get stats for other certifications
      const otherCertStats = await WorkerProfile.aggregate([
        { $unwind: '$otherCertifications' },
        {
          $group: {
            _id: '$otherCertifications.verificationStatus',
            count: { $sum: 1 }
          }
        }
      ]);

      const otherCertStatusCounts = {
        Pending: 0,
        Verified: 0,
        Rejected: 0,
        'Expiring Soon': 0,
        Expired: 0
      };

      // Process other certification stats
      otherCertStats.forEach(stat => {
        otherCertStatusCounts[stat._id] = stat.count;
      });

      // Calculate total
      const totalOtherCerts = Object.values(otherCertStatusCounts).reduce((sum, count) => sum + count, 0);

      const result = {
        ...otherCertStatusCounts,
        total: totalOtherCerts
      };

      logger.info('📊 Other certifications statistics generated', {
        totalOtherCertifications: totalOtherCerts
      });

      return {
        success: true,
        data: result
      };

    } catch (error) {
      logger.error('❌ Error getting other certifications stats:', error);
      throw error;
    }
  }

  /**
   * Update other certifications statuses only
   * @returns {Promise<Object>} Update results
   */
  static async updateOtherCertifications() {
    const startTime = Date.now();
    try {
      logger.info('🚀 Starting other certifications status update process...', {
        timestamp: new Date().toISOString(),
        process: 'other-certifications-status-update'
      });
      
      const results = {
        totalProcessed: 0,
        updatedToExpiringSoon: 0,
        updatedToExpired: 0,
        notificationsSent: 0,
        errors: []
      };

      // Get all worker profiles with other certifications only
      const workerProfiles = await WorkerProfile.find({
        'otherCertifications.0': { $exists: true }
      }).populate('user', 'firstName lastName email');

      logger.info(`📊 Found ${workerProfiles.length} worker profiles with other certifications`);

      // Process each profile
      for (let i = 0; i < workerProfiles.length; i++) {
        const profile = workerProfiles[i];
        try {
          logger.info(`🔄 Processing profile ${i + 1}/${workerProfiles.length} (${profile._id})`, {
            userId: profile.user?._id,
            userName: profile.user ? `${profile.user.firstName} ${profile.user.lastName}` : 'Unknown',
            otherCertificationsCount: profile.otherCertifications?.length || 0
          });

          const profileResults = await this.updateProfileOtherCertifications(profile);
          
          results.totalProcessed += profileResults.totalProcessed;
          results.updatedToExpiringSoon += profileResults.updatedToExpiringSoon;
          results.updatedToExpired += profileResults.updatedToExpired;
          results.notificationsSent += profileResults.notificationsSent;
          
          if (profileResults.errors.length > 0) {
            results.errors.push(...profileResults.errors);
          }

          logger.info(`✅ Profile ${i + 1} processed successfully`, {
            profileId: profile._id,
            processed: profileResults.totalProcessed,
            updated: profileResults.updatedToExpiringSoon + profileResults.updatedToExpired,
            notificationsSent: profileResults.notificationsSent
          });
        } catch (error) {
          logger.error(`❌ Error processing profile ${profile._id}:`, {
            profileId: profile._id,
            error: error.message,
            stack: error.stack
          });
          results.errors.push({
            profileId: profile._id,
            error: error.message
          });
        }
      }

      const executionTime = Date.now() - startTime;
      logger.info('🎉 Other certifications status update process completed', {
        executionTime: `${executionTime}ms`,
        results: {
          totalProcessed: results.totalProcessed,
          updatedToExpiringSoon: results.updatedToExpiringSoon,
          updatedToExpired: results.updatedToExpired,
          notificationsSent: results.notificationsSent,
          errorsCount: results.errors.length
        }
      });

      return {
        success: true,
        data: {
          ...results,
          executionTime: `${executionTime}ms`,
          processedAt: new Date().toISOString()
        }
      };

    } catch (error) {
      const executionTime = Date.now() - startTime;
      logger.error('💥 Error in updateOtherCertifications:', {
        error: error.message,
        stack: error.stack,
        executionTime: `${executionTime}ms`
      });
      throw error;
    }
  }

  /**
   * Update other certifications statuses for a specific worker profile
   * @param {Object} profile - Worker profile document
   * @returns {Promise<Object>} Update results for this profile
   */
  static async updateProfileOtherCertifications(profile) {
    const results = {
      totalProcessed: 0,
      updatedToExpiringSoon: 0,
      updatedToExpired: 0,
      notificationsSent: 0,
      errors: []
    };

    let hasUpdates = false;
    const updatedCertifications = [];

    // Get all certifications for verification status check
    const allCertifications = [...(profile.certifications || []), ...(profile.otherCertifications || [])];

    // Process other certifications only
    if (profile.otherCertifications && profile.otherCertifications.length > 0) {
      logger.info(`📄 Processing ${profile.otherCertifications.length} other certifications for profile ${profile._id}`);
      
      for (const otherCert of profile.otherCertifications) {
        try {
          results.totalProcessed++;
          
          // Skip if no expiry date (other certifications might not have expiry dates)
          if (!otherCert.expiryDate) {
            logger.debug(`⏭️ Skipping other certification ${otherCert._id} - no expiry date`);
            continue;
          }

          const currentStatus = otherCert.verificationStatus;
          const newStatus = this.calculateCertificateStatus(otherCert.expiryDate, currentStatus);
          
          // Only update if status has changed
          if (newStatus !== currentStatus) {
            otherCert.verificationStatus = newStatus;
            otherCert.verificationDate = new Date();
            
            // Clear rejection reason if status is not Rejected
            if (newStatus !== 'Rejected') {
              otherCert.rejectionReason = undefined;
            }

            updatedCertifications.push({
              certification: otherCert,
              oldStatus: currentStatus,
              newStatus,
              type: 'otherCertification'
            });

            hasUpdates = true;

            // Count updates
            if (newStatus === 'Expiring Soon') {
              results.updatedToExpiringSoon++;
            } else if (newStatus === 'Expired') {
              results.updatedToExpired++;
            }

            logger.info(`🔄 Updated other certification ${otherCert._id}: ${currentStatus} → ${newStatus}`);
          }
        } catch (error) {
          logger.error(`❌ Error processing other certification ${otherCert._id}:`, error);
          results.errors.push({
            certificationId: otherCert._id,
            type: 'otherCertification',
            error: error.message
          });
        }
      }
    }

    // Always recalculate overall verification status based on current certificate statuses
    // This ensures profiles are unverified if ANY certificate is not 'Verified'
    try {
      const newOverallStatus = calculateOverallVerificationStatus(profile);
      const oldOverallStatus = profile.verificationStatus?.overall || 'Unverified';
      
      // Check if any certificate is not verified
      const hasNonVerifiedCert = allCertifications.some(cert => cert.verificationStatus !== 'Verified');
      
      // Update overall status if it needs to change
      if (newOverallStatus !== oldOverallStatus) {
        profile.verificationStatus.overall = newOverallStatus;
        hasUpdates = true; // Mark as updated so we save the profile
        
        // Send notification for overall verification status change
        try {
          await this.sendOverallVerificationStatusNotification(
            profile.user._id,
            oldOverallStatus,
            newOverallStatus,
            profile.user,
            allCertifications
          );
          results.notificationsSent++;
          logger.info(`📧 Notification sent for overall verification status change: ${oldOverallStatus} → ${newOverallStatus}`);
        } catch (notificationError) {
          logger.error('❌ Error sending overall verification status notification:', notificationError);
          results.errors.push({
            profileId: profile._id,
            type: 'overall_status_notification',
            error: `Notification failed: ${notificationError.message}`
          });
        }
        
        logger.info(`🔄 Updated overall verification status for profile ${profile._id}: ${oldOverallStatus} → ${newOverallStatus}`, {
          profileId: profile._id,
          userId: profile.user?._id,
          reason: 'Certificate status check - any non-verified certificate triggers unverified status'
        });
      }
      
      // If any certificate is not verified, set identityVerified to false
      if (hasNonVerifiedCert && profile.verificationStatus?.identityVerified) {
        profile.verificationStatus.identityVerified = false;
        hasUpdates = true;
        logger.info(`🔄 Set identityVerified to false for profile ${profile._id} due to non-verified certificates`, {
          profileId: profile._id,
          userId: profile.user?._id,
          reason: 'Certificates not verified - identity verification revoked'
        });
      }
      
      // Save profile if there were updates (certificate status changes or overall status change)
      if (hasUpdates) {
        await profile.save();
        logger.info(`💾 Saved profile ${profile._id} with ${updatedCertifications.length} updated other certifications`);
        
        // Send notifications for certificate status changes
        for (const update of updatedCertifications) {
          try {
            await this.sendStatusChangeNotification(
              profile.user._id,
              update.certification,
              update.oldStatus,
              update.newStatus,
              profile.user,
              update.type
            );
            results.notificationsSent++;
          } catch (notificationError) {
            logger.error('❌ Error sending notification:', notificationError);
            results.errors.push({
              certificationId: update.certification._id,
              type: update.type,
              error: `Notification failed: ${notificationError.message}`
            });
          }
        }
      } else {
        logger.info(`✅ No updates needed for profile ${profile._id} - all certificates verified`);
      }
    } catch (saveError) {
      logger.error(`❌ Error saving profile ${profile._id}:`, saveError);
      results.errors.push({
        profileId: profile._id,
        error: saveError.message
      });
    }

    return results;
  }
}

module.exports = CertificateStatusService;
