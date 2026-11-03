const express= require('express');
const router = express.Router();
const DocumentTrackingController = require('../controllers/docment-tracking.controller');
const authMiddleware = require('../middlewares/authMiddleware');

router.use(authMiddleware.protect);

router.post('/save',DocumentTrackingController.saveAssociatedDocumnetTracker);
router.get('/user', DocumentTrackingController.getUserDocuments);
router.delete('/clear', DocumentTrackingController.clearUserDocuments);

module.exports = router;