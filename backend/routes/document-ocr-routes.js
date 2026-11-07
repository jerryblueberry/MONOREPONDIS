const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const documentOcrController = require('../controllers/document-ocr-controller');

router.use(authMiddleware.protect);

router.post('/process', documentOcrController.processDocument);

module.exports = router;
