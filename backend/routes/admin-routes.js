const express = require('express');
const adminController = require('../controllers/admin-controller');
const adminDashboardController = require('../controllers/admin-dashboardData-controller');
const authMiddleware = require('../middlewares/authMiddleware');
const adminClientManagementController = require('../controllers/client-controllers/admin-client-management');
const adminUsersController = require('../controllers/admin-users-controller');
const adminCareRecordAuditController = require('../controllers/admin-care-record-audit-controller');
const router = express.Router();

router.use(authMiddleware.protect);
router.get('/workers',authMiddleware.restrictTo('admin'),adminController.getAllWorkers);
router.get('/workers/:workerId',authMiddleware.restrictTo('admin'),adminController.getWorkerById);
router.put('/workers/:workerId/certifications/:certificationId/status', authMiddleware.restrictTo('admin'), adminController.updateCertificationStatus);
router.delete('/workers/:workerId/certifications/:certificationId', authMiddleware.restrictTo('admin'), adminController.deleteCertificationFromWorker);
router.patch('/workers/:workerId/verification-status', authMiddleware.restrictTo('admin'),adminController.updateVerificationStatusByAdmin);

// Delete both worker profile and user by userId (admin only)
router.delete('/workers/:userId', authMiddleware.restrictTo('admin'), adminController.deleteWorkerAndUserByUserId);

// Delete unused documents and cleanup document tracking
router.delete('/documents/usage/:userId', authMiddleware.restrictTo('admin'), adminController.deleteUnwantedDocuments);

// Get all Cloudinary documents with worker mapping and usage status
router.get('/cloudinary/documents', authMiddleware.restrictTo('admin'), adminController.getAllCloudinaryDocuments);

// Admin Dashboard Analytics Routes
router.get('/dashboard/kpis', authMiddleware.restrictTo('admin'), adminDashboardController.getDashboardKpis);
router.get('/dashboard/details', authMiddleware.restrictTo('admin'), adminDashboardController.getDashboardDetails);
router.get('/dashboard/overview', authMiddleware.restrictTo('admin'), adminDashboardController.getDashboardOverview);
router.get('/dashboard/users/analytics', authMiddleware.restrictTo('admin'), adminDashboardController.getUserAnalytics);
router.get('/dashboard/workers/performance', authMiddleware.restrictTo('admin'), adminDashboardController.getWorkerPerformanceMetrics);
router.get('/dashboard/references/analytics', authMiddleware.restrictTo('admin'), adminDashboardController.getReferenceAnalytics);
router.get('/dashboard/timesheets/analytics', authMiddleware.restrictTo('admin'), adminDashboardController.getTimesheetAnalytics);
router.get('/dashboard/system/health', authMiddleware.restrictTo('admin'), adminDashboardController.getSystemHealth);
router.get('/dashboard/activity/recent', authMiddleware.restrictTo('admin'), adminDashboardController.getRecentActivity);
router.get('/dashboard/notifications/analytics', authMiddleware.restrictTo('admin'), adminDashboardController.getNotificationAnalytics);

// Every account in the user collection. Admin only.
router.get('/users', authMiddleware.restrictTo('admin'), adminUsersController.listUsers);
router.post('/users', authMiddleware.restrictTo('admin'), adminUsersController.createUser);
router.get('/users/:id', authMiddleware.restrictTo('admin'), adminUsersController.getUser);
router.get('/users/:id/activity', authMiddleware.restrictTo('admin'), adminUsersController.getUserActivity);
router.patch('/users/:id', authMiddleware.restrictTo('admin'), adminUsersController.updateUserAccount);

//  Admin Client Management Routes
router.get('/clients', authMiddleware.restrictTo('admin'), adminClientManagementController.getClients);
router.get('/clients/export', authMiddleware.restrictTo('admin'), adminClientManagementController.exportClients);
router.get('/client/:id', authMiddleware.restrictTo('admin'), adminClientManagementController.getClientById);
router.patch('/client/:id', authMiddleware.restrictTo('admin'), adminClientManagementController.updateClientById);
router.patch(
  '/client/:id/documents/:documentId/verify',
  authMiddleware.restrictTo('admin'),
  adminClientManagementController.verifyClientDocument,
);
router.delete('/client/:id', authMiddleware.restrictTo('admin'), adminClientManagementController.deleteClientById);

// Reactivate soft-deleted client profile and user account
router.post('/client/:id/reactivate', authMiddleware.restrictTo('admin'), adminClientManagementController.reactivateClientById);

// Bulk status update for multiple clients
router.post('/clients/bulk-update-status', authMiddleware.restrictTo('admin'), adminClientManagementController.bulkUpdateClientStatus);

// Care-record compliance audit (timesheets + progress notes)
router.get(
  '/care-records/audit-logs',
  authMiddleware.restrictTo('admin'),
  adminCareRecordAuditController.listCareRecordAuditLogs
);

module.exports = router;