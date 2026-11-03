const express = require('express');
const router = express.Router();
const { removeOtherCertification } = require('../controllers/worker-other-certifications');
const authMiddleware = require('../middlewares/authMiddleware');
router.use(authMiddleware.protect);

router.delete('/:otherCertificationId', removeOtherCertification);

module.exports = router;