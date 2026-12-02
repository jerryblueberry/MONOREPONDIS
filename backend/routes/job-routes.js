const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const jobController = require('../controllers/job-controller');

router.use(authMiddleware.protect);

// Worker browse / apply
router.get(
  '/available',
  authMiddleware.restrictTo('worker'),
  jobController.listAvailableJobs
);
router.post(
  '/:id/apply',
  authMiddleware.restrictTo('worker'),
  jobController.applyToJob
);
router.delete(
  '/:id/apply',
  authMiddleware.restrictTo('worker'),
  jobController.withdrawFromJob
);

// Client job CRUD
router.post('/', authMiddleware.restrictTo('client'), jobController.createJob);
router.get('/mine', authMiddleware.restrictTo('client'), jobController.listMyJobs);
router.get('/:id/matches', authMiddleware.restrictTo('client'), jobController.getJobMatches);
router.get(
  '/:id/applicants',
  authMiddleware.restrictTo('client'),
  jobController.listApplicants
);
router.patch(
  '/:id/applicants/:workerUserId',
  authMiddleware.restrictTo('client'),
  jobController.updateApplicant
);
router.post('/:id/publish', authMiddleware.restrictTo('client'), jobController.publishJob);
router.post('/:id/cancel', authMiddleware.restrictTo('client'), jobController.cancelJob);
router.post('/:id/fill', authMiddleware.restrictTo('client'), jobController.fillJob);
router.patch('/:id', authMiddleware.restrictTo('client'), jobController.updateJob);
router.get('/:id', jobController.getJob);

module.exports = router;
