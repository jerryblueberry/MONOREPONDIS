const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const messages = require('../controllers/client-controllers/clientMessages');

const router = express.Router();

router.use(authMiddleware.protect);

router.get('/conversations', messages.listConversations);
router.post('/conversations', authMiddleware.restrictTo('client'), messages.createConversation);
router.get('/conversations/:id/messages', messages.listMessages);
router.post('/conversations/:id/messages', messages.sendMessage);

module.exports = router;
