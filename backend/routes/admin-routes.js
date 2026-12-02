const express = require('express');
const adminController = require('../controllers/admin-controller');
const adminDashboardController = require('../controllers/admin-dashboardData-controller');
const authMiddleware = require('../middlewares/authMiddleware');
const adminClientManagementController = require('../controllers/client-controllers/admin-client-management');
const adminUsersController = require('../controllers/admin-users-controller');
const adminCareRecordAuditController = require('../controllers/admin-care-record-audit-controller');
const adminComplianceController = require('../controllers/admin-compliance-controller');
const adminMatchingController = require('../controllers/admin-matching-controller');
const adminGovernanceController = require('../controllers/admin-governance-controller');
const adminInsightsController = require('../controllers/admin-insights-controller');
const documentExpiryController = require('../controllers/document-expiry-controller');
const adminDocumentIntelligenceController = require('../controllers/admin-document-intelligence-controller');
const router = express.Router();

router.use(authMiddleware.protect);

// Phase 5 — advanced insights
router.get(
  '/insights/overview',
  authMiddleware.restrictTo('admin'),
  adminInsightsController.getOverview,
);
router.get(
  '/insights/forecast',
  authMiddleware.restrictTo('admin'),
  adminInsightsController.getForecast,
);
router.get(
  '/insights/quality',
  authMiddleware.restrictTo('admin'),
  adminInsightsController.getQuality,
);
router.get(
  '/insights/geo',
  authMiddleware.restrictTo('admin'),
  adminInsightsController.getGeo,
);

// Phase 4 — governance
router.get(
  '/platform/settings',
  authMiddleware.restrictTo('admin'),
  adminGovernanceController.getPlatformSettings,
);
router.patch(
  '/platform/settings',
  authMiddleware.restrictTo('admin'),
  adminGovernanceController.updatePlatformSettings,
);
router.get(
  '/platform/compliance-requirements',
  authMiddleware.restrictTo('admin'),
  adminGovernanceController.listComplianceRequirements,
);
router.post(
  '/platform/compliance-requirements',
  authMiddleware.restrictTo('admin'),
  adminGovernanceController.createComplianceRequirement,
);
router.patch(
  '/platform/compliance-requirements/:id',
  authMiddleware.restrictTo('admin'),
  adminGovernanceController.updateComplianceRequirement,
);
router.get(
  '/platform/incidents',
  authMiddleware.restrictTo('admin'),
  adminGovernanceController.listIncidents,
);
router.post(
  '/platform/incidents',
  authMiddleware.restrictTo('admin'),
  adminGovernanceController.createIncident,
);
router.get(
  '/platform/incidents/:id',
  authMiddleware.restrictTo('admin'),
  adminGovernanceController.getIncident,
);
router.patch(
  '/platform/incidents/:id/status',
  authMiddleware.restrictTo('admin'),
  adminGovernanceController.updateIncidentStatus,
);
router.get(
  '/platform/consent-versions',
  authMiddleware.restrictTo('admin'),
  adminGovernanceController.listConsentVersions,
);
router.post(
  '/platform/consent-versions',
  authMiddleware.restrictTo('admin'),
  adminGovernanceController.createConsentVersion,
);
router.post(
  '/platform/consent-versions/:id/publish',
  authMiddleware.restrictTo('admin'),
  adminGovernanceController.publishConsentVersion,
);
router.get(
  '/platform/audit',
  authMiddleware.restrictTo('admin'),
  adminGovernanceController.listPlatformAudit,
);

// Phase 3 — marketplace matching / utilization / availability
router.get(
  '/matching/assignments',
  authMiddleware.restrictTo('admin'),
  adminMatchingController.listAssignments,
);
router.get(
  '/matching/assignments/:jobId',
  authMiddleware.restrictTo('admin'),
  adminMatchingController.getAssignment,
);
router.post(
  '/matching/assignments/:jobId/snapshot',
  authMiddleware.restrictTo('admin'),
  adminMatchingController.refreshComplianceSnapshot,
);
router.get(
  '/matching/unmatched-clients',
  authMiddleware.restrictTo('admin'),
  adminMatchingController.listUnmatchedClients,
);
router.get(
  '/matching/utilization',
  authMiddleware.restrictTo('admin'),
  adminMatchingController.getUtilization,
);
router.get(
  '/matching/availability',
  authMiddleware.restrictTo('admin'),
  adminMatchingController.listAvailability,
);

// Ops console — compliance + queues (Phase 1)
router.get(
  '/compliance/workers/summary',
  authMiddleware.restrictTo('admin'),
  adminComplianceController.getWorkerComplianceSummary,
);
router.get(
  '/compliance/documents',
  authMiddleware.restrictTo('admin'),
  adminComplianceController.listComplianceDocuments,
);
router.get(
  '/compliance/expiring',
  authMiddleware.restrictTo('admin'),
  adminComplianceController.listExpiringCredentials,
);
router.get(
  '/document-expiry/overview',
  authMiddleware.restrictTo('admin'),
  documentExpiryController.getOverview,
);
router.get(
  '/document-expiry',
  authMiddleware.restrictTo('admin'),
  documentExpiryController.listDocuments,
);
router.get(
  '/document-expiry/:profileId/:certId',
  authMiddleware.restrictTo('admin'),
  documentExpiryController.getDocument,
);
router.post(
  '/document-expiry/:profileId/:certId/remind',
  authMiddleware.restrictTo('admin'),
  documentExpiryController.remind,
);
router.patch(
  '/document-expiry/:profileId/:certId/date',
  authMiddleware.restrictTo('admin'),
  documentExpiryController.correctExpiryDate,
);
router.get(
  '/notifications/delivery',
  authMiddleware.restrictTo('admin'),
  documentExpiryController.listDeliveryFailures,
);
router.get(
  '/compliance/workers/:workerProfileId/eligibility',
  authMiddleware.restrictTo('admin'),
  adminComplianceController.getWorkerEligibility,
);
router.get('/queues', authMiddleware.restrictTo('admin'), adminComplianceController.getOperationalQueues);
router.get('/workers',authMiddleware.restrictTo('admin'),adminController.getAllWorkers);
router.get('/workers/:workerId',authMiddleware.restrictTo('admin'),adminController.getWorkerById);
router.put('/workers/:workerId/certifications/:certificationId/status', authMiddleware.restrictTo('admin'), adminController.updateCertificationStatus);
router.delete('/workers/:workerId/certifications/:certificationId', authMiddleware.restrictTo('admin'), adminController.deleteCertificationFromWorker);
router.patch('/workers/:workerId/verification-status', authMiddleware.restrictTo('admin'),adminController.updateVerificationStatusByAdmin);

// Document Intelligence — admin extract + human review (target-worker identity)
router.post(
  '/workers/:workerId/documents/process',
  authMiddleware.restrictTo('admin'),
  adminDocumentIntelligenceController.processWorkerDocument,
);
router.get(
  '/workers/:workerId/document-reviews',
  authMiddleware.restrictTo('admin'),
  adminDocumentIntelligenceController.listWorkerDocumentReviews,
);
router.get(
  '/document-reviews/:reviewId',
  authMiddleware.restrictTo('admin'),
  adminDocumentIntelligenceController.getDocumentReview,
);
router.post(
  '/document-reviews/:reviewId/submit',
  authMiddleware.restrictTo('admin'),
  adminDocumentIntelligenceController.submitDocumentReview,
);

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

// Central rostering (feature-flagged)
const { adminRouter: rosteringAdminRouter } = require('./rostering-routes');
router.use('/roster', rosteringAdminRouter);

module.exports = router;