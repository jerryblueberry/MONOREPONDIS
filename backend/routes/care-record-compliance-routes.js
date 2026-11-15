const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const ComplianceController = require('../controllers/care-record-compliance-controller');

const router = express.Router();

router.use(authMiddleware.protect);

router.get(
  '/dashboard',
  authMiddleware.restrictTo('admin'),
  ComplianceController.getComplianceDashboard,
);

router.get(
  '/policy',
  authMiddleware.restrictTo('admin'),
  ComplianceController.getPolicy,
);

router.put(
  '/policy',
  authMiddleware.restrictTo('admin'),
  ComplianceController.putPolicy,
);

module.exports = router;
