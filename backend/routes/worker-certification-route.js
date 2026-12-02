const express = require('express');
const certificationController = require('../controllers/worker-certificate-controller');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// Catalog reads: any authenticated user (workers need types during onboarding).
router.use(authMiddleware.protect);

router.get('/', certificationController.getCertificationType);
router.get('/:id', certificationController.getCertificationTypeById);

// Mutations: admin only
router.post('/seed', authMiddleware.restrictTo('admin'), certificationController.createCertificationType);
router.put('/:id', authMiddleware.restrictTo('admin'), certificationController.updateCertificationType);
router.delete('/:id', authMiddleware.restrictTo('admin'), certificationController.deleteCertificationType);

module.exports = router;
