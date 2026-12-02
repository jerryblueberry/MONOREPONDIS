const express = require('express');
const router = express.Router();
const onBoardingController = require('../controllers/worker-profile-controller')
const workerSettingsController = require('../controllers/worker-settings-controller');
const documentExpiryController = require('../controllers/document-expiry-controller');
const authMiddleware = require('../middlewares/authMiddleware');
const profileCompletionMiddleware = require('../middlewares/profileCompletionMiddleware')
const onboardingAudit = require('../middlewares/onboardingAudit');

router.use(authMiddleware.protect);
router.use(onboardingAudit);
//  Left for verify email check?????
router.use(profileCompletionMiddleware.calculateProfileCompletion);

// Phase 2 — worker notification preferences
router.get(
  '/settings/notifications',
  authMiddleware.restrictTo('worker'),
  workerSettingsController.getNotifications
);
router.patch(
  '/settings/notifications',
  authMiddleware.restrictTo('worker'),
  workerSettingsController.updateNotifications
);

router.get('/status',onBoardingController.getStatus);
router.get('/overview', onBoardingController.getOverview);
router.post('/step/profile',  onBoardingController.saveProfileStep);
router.put('/update-profile', onBoardingController.updateProfile); // New route for profile updates
router.post('/step/availability',onBoardingController.saveAvailabilityStep);
router.post('/step/certifications' ,onBoardingController.saveCertificationStep);
// Certification view/update by type id
router.get(
  '/documents/expiry',
  authMiddleware.restrictTo('worker'),
  documentExpiryController.workerExpiryList,
);
router.post(
  '/certifications/:certId/replace',
  authMiddleware.restrictTo('worker'),
  documentExpiryController.workerReplace,
);
router.get('/certifications/:typeId', onBoardingController.getCertificationByType);
router.put('/certifications/:typeId', onBoardingController.updateCertificationByType);
// Delete a specific document on a certification by its Cloudinary publicId
router.delete('/certifications/:typeId/documents/:publicId', onBoardingController.deleteCertificationDocumentByType);

// for the step of the health Information
router.post('/step/health-info',onBoardingController.postHealthInfo);
router.post('/step/work-history',onBoardingController.saveWorkHistoryStep);
// PATCH endpoint for updating work history sections (dashboard editing)
router.patch('/work-history/:section', onBoardingController.updateWorkHistorySection);
// Remove the previous resume after a successful replacement upload
router.post('/cv/discard', onBoardingController.discardReplacedCv);
//  For deleting the image
router.post('/delete-cloudinary',onBoardingController.deleteImageFromCloudinary);

// Add missing routes that match controller functions
router.post('/complete', onBoardingController.completeOnboarding);
router.get('/resume', onBoardingController.resumeOnboarding);
router.post('/other-certifications', onBoardingController.createOtherCertification);
// Other certifications CRUD (user self-edit)
router.get('/other-certifications/:id', onBoardingController.getOtherCertificationById);
router.put('/other-certifications/:id', onBoardingController.updateOtherCertificationById);
router.delete('/other-certifications/:id', onBoardingController.deleteOtherCertificationById);

// Admin routes for other certifications verification
router.post('/admin/verify-other-certification', authMiddleware.restrictTo('admin'), onBoardingController.verifyOtherCertification);
router.get('/admin/other-certifications', authMiddleware.restrictTo('admin'), onBoardingController.getAllOtherCertifications);

module.exports = router;