const express = require('express');
const MindeeController = require('../controller/minde-controller');

const router = express.Router();

// POST /api/mindee/extract - Extract data from document URL
router.post('/extract', MindeeController.extractDataFromDocument);

module.exports = router;