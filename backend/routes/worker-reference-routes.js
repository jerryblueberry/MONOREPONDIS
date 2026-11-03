const express = require('express');
const router = express.Router();
const referenceController = require('../controllers/worker-reference-controller');
const questionnaireController = require('../controllers/worker-reference-questonniare-controller');
const authMiddleware = require('../middlewares/authMiddleware');

// =============================================================================
// PUBLIC ROUTES (NO AUTH REQUIRED) - MUST BE FIRST!
// =============================================================================
router.post('/respond/:token', referenceController.submitReferenceResponse); // public (token-based)
router.get('/respond/:token', referenceController.getReferenceByToken); // public (token-based)

// =============================================================================
// PROTECTED ROUTES - REQUIRE AUTHENTICATION
// =============================================================================

// Reference management routes
// Overview must be declared BEFORE any '/:id' param route to avoid casting 'overview' as ObjectId
router.get('/overview', authMiddleware.protect, referenceController.getOverview);
router.get('/', authMiddleware.protect, referenceController.getAllReferences);
router.get('/stats', authMiddleware.protect, authMiddleware.restrictTo('admin'), referenceController.getReferenceStats);
router.get('/completion-stats', authMiddleware.protect, authMiddleware.restrictTo('admin'), referenceController.getCompletionStats);
router.post('/sync', authMiddleware.protect, referenceController.syncReferences);
router.post('/:id/send-email', authMiddleware.protect, referenceController.sendReferenceEmail);
router.get('/worker/:workerId', authMiddleware.protect, referenceController.getWorkerReferences);
router.get('/:id', authMiddleware.protect, referenceController.getReferenceById);

// Admin management routes
router.put('/:id/status', authMiddleware.protect, authMiddleware.restrictTo('admin'), referenceController.updateReferenceStatus);
router.post('/:id/notes', authMiddleware.protect, authMiddleware.restrictTo('admin'), referenceController.addAdminNote);
router.post('/:id/refresh-token', authMiddleware.protect, authMiddleware.restrictTo('admin'), referenceController.refreshReferenceToken);
router.delete('/:id', authMiddleware.protect, authMiddleware.restrictTo('admin'), referenceController.deleteReference);

// Bulk operations
router.put('/bulk/status', authMiddleware.protect, authMiddleware.restrictTo('admin'), referenceController.bulkUpdateStatus);
router.post('/bulk/send-emails', authMiddleware.protect, authMiddleware.restrictTo('admin'), referenceController.bulkSendEmails);
router.post('/bulk/sync', authMiddleware.protect, authMiddleware.restrictTo('admin'), referenceController.bulkSyncReferences);

// Export
router.get('/export', authMiddleware.protect, authMiddleware.restrictTo('admin'), referenceController.exportReferences);

// Questionnaire endpoints
router.post('/questionnaires', authMiddleware.protect, authMiddleware.restrictTo('admin'), questionnaireController.createQuestionnaire);
router.get('/questionnaires/all', questionnaireController.getAllQuestionnaires);
router.get('/questionnaires/:id', questionnaireController.getQuestionnaireById);
router.put('/questionnaires/:id', authMiddleware.protect, authMiddleware.restrictTo('admin'), questionnaireController.updateQuestionnaire);
router.patch('/questionnaires/:id/deactivate', authMiddleware.protect, authMiddleware.restrictTo('admin'), questionnaireController.deactivateQuestionnaire);

module.exports = router; 