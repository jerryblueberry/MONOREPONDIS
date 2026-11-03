const express = require('express');
const router = express.Router();
const DemoController= require('../controller/demo-controller');

router.post('/extract-license-data', DemoController.extractDocumentData);

module.exports = router;
