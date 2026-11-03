const express = require('express');
const notificationController = require('../controllers/notification-controller');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// Apply authentication middleware to all routes
router.use(authMiddleware.protect);

// Lightweight overview for dashboard
router.get('/overview', notificationController.getOverview);

// User notification routes (accessible to all authenticated users)
router.get('/user/notifications', notificationController.getUserNotifications);
router.get('/user/stats', notificationController.getNotificationStats);
router.get('/user/unread-count', notificationController.getUnreadCount);
router.get('/user/recent', notificationController.getRecentNotifications);
router.get('/user/poll', notificationController.pollNotifications);
router.patch('/user/notifications/:notificationId/read', notificationController.markAsRead);
router.patch('/user/notifications/read-all', notificationController.markAllAsRead);
router.delete('/user/notifications/:notificationId', notificationController.deleteNotification);

// Admin-only notification routes
router.post('/admin/create', authMiddleware.restrictTo('admin'), notificationController.createNotification);
router.post('/admin/bulk-create', authMiddleware.restrictTo('admin'), notificationController.createBulkNotifications);
router.delete('/admin/cleanup', authMiddleware.restrictTo('admin'), notificationController.cleanupExpiredNotifications);

module.exports = router;
