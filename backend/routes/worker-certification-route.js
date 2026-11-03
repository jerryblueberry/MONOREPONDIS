const express = require('express');

const certificationController = require('../controllers/worker-certificate-controller')
const router = express.Router();


router.post('/seed',certificationController.createCertificationType); // only by admin

router.get('/',certificationController.getCertificationType);
router.get('/:id',certificationController.getCertificationTypeById);
router.delete('/:id',certificationController.deleteCertificationType);
router.put('/:id',certificationController.updateCertificationType);

module.exports = router;