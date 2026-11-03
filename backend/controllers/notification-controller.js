const asyncHandler = require('express-async-handler');
const NotificationService = require('../services/notificationService');
const AppError = require('../utils/appError');
const { logger } = require('../config/logger');

/**
 * Notification Controller - Handles all notification-related HTTP requests
 * Following RESTful API best practices
 */

// Get user notifications
exports.getUserNotifications = asyncHandler(async (req, res) => {
  try {
    const userId = req.user._id;
    const {
      unreadOnly = false,
      limit = 20,
      skip = 0,
      page,
      cursor,
      mode,
      type,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    const result = await NotificationService.getUserNotifications(userId, {
      unreadOnly: unreadOnly === 'true',
      limit,
      skip,
      page,
      cursor,
      mode,
      type: type || null,
      sortBy,
      sortOrder
    });

    res.status(200).json({
      status: 'success',
      data: result.data
    });

  } catch (error) {
    logger.error('Error in getUserNotifications:', error);
    throw new AppError(error.message || 'Error fetching notifications', 500);
  }
});

// Get notification statistics
exports.getNotificationStats = asyncHandler(async (req, res) => {
  try {
    const userId = req.user._id;
    const result = await NotificationService.getNotificationStats(userId);

    res.status(200).json({
      status: 'success',
      data: result.data
    });

  } catch (error) {
    logger.error('Error in getNotificationStats:', error);
    throw new AppError(error.message || 'Error fetching notification stats', 500);
  }
});

// Get unread count (lightweight for polling)
exports.getUnreadCount = asyncHandler(async (req, res) => {
  try {
    const userId = req.user._id;
    const result = await NotificationService.getUnreadCount(userId);

    res.status(200).json({
      status: 'success',
      data: result.data
    });

  } catch (error) {
    logger.error('Error in getUnreadCount:', error);
    throw new AppError(error.message || 'Error fetching unread count', 500);
  }
});

// Get recent notifications (optimized for dashboard)
exports.getRecentNotifications = asyncHandler(async (req, res) => {
  try {
    const userId = req.user._id;
    const { limit = 10 } = req.query;
    const result = await NotificationService.getRecentNotifications(userId, parseInt(limit));

    res.status(200).json({
      status: 'success',
      data: result.data
    });

  } catch (error) {
    logger.error('Error in getRecentNotifications:', error);
    throw new AppError(error.message || 'Error fetching recent notifications', 500);
  }
});

// Poll for new notifications (optimized for real-time updates)
exports.pollNotifications = asyncHandler(async (req, res) => {
  try {
    const userId = req.user._id;
    const { since } = req.query;
    
    const sinceDate = since ? new Date(since) : null;
    const result = await NotificationService.getUserNotifications(userId, {
      unreadOnly: true,
      limit: 50,
      since: sinceDate
    });

    res.status(200).json({
      status: 'success',
      data: result.data
    });

  } catch (error) {
    logger.error('Error in pollNotifications:', error);
    throw new AppError(error.message || 'Error polling notifications', 500);
  }
});

// Dashboard overview: recent + unreadCount (lightweight)
exports.getOverview = asyncHandler(async (req, res) => {
  try {
    const userId = req.user._id;
    const [recentResp, unreadResp] = await Promise.all([
      NotificationService.getRecentNotifications(userId, 9),
      NotificationService.getUnreadCount(userId)
    ]);

    res.status(200).json({
      recent: recentResp?.data?.notifications || [],
      unreadCount: unreadResp?.data?.unreadCount || 0
    });
  } catch (error) {
    logger.error('Error in notifications overview:', error);
    throw new AppError(error.message || 'Error fetching notifications overview', 500);
  }
});

// Mark notification as read
exports.markAsRead = asyncHandler(async (req, res) => {
  try {
    const { notificationId } = req.params;
    const userId = req.user._id;

    const result = await NotificationService.markAsRead(notificationId, userId);

    res.status(200).json({
      status: 'success',
      message: 'Notification marked as read',
      data: result.data
    });

  } catch (error) {
    logger.error('Error in markAsRead:', error);
    throw new AppError(error.message || 'Error marking notification as read', 500);
  }
});

// Mark all notifications as read
exports.markAllAsRead = asyncHandler(async (req, res) => {
  try {
    const userId = req.user._id;
    const result = await NotificationService.markAllAsRead(userId);

    res.status(200).json({
      status: 'success',
      message: `${result.data.modifiedCount} notifications marked as read`,
      data: result.data
    });

  } catch (error) {
    logger.error('Error in markAllAsRead:', error);
    throw new AppError(error.message || 'Error marking all notifications as read', 500);
  }
});

// Delete notification
exports.deleteNotification = asyncHandler(async (req, res) => {
  try {
    const { notificationId } = req.params;
    const userId = req.user._id;

    const result = await NotificationService.deleteNotification(notificationId, userId);

    res.status(200).json({
      status: 'success',
      message: 'Notification deleted successfully',
      data: result.data
    });

  } catch (error) {
    logger.error('Error in deleteNotification:', error);
    throw new AppError(error.message || 'Error deleting notification', 500);
  }
});

// Create notification (Admin only)
exports.createNotification = asyncHandler(async (req, res) => {
  try {
    const { recipientId, type, title, message, relatedResource } = req.body;

    const result = await NotificationService.createNotification({
      recipientId,
      type,
      title,
      message,
      relatedResource
    });

    res.status(201).json({
      status: 'success',
      message: 'Notification created successfully',
      data: result.data
    });

  } catch (error) {
    logger.error('Error in createNotification:', error);
    throw new AppError(error.message || 'Error creating notification', 500);
  }
});

// Create bulk notifications (Admin only)
exports.createBulkNotifications = asyncHandler(async (req, res) => {
  try {
    const { notifications } = req.body;

    if (!Array.isArray(notifications) || notifications.length === 0) {
      throw new AppError('Notifications array is required and must not be empty', 400);
    }

    const result = await NotificationService.createBulkNotifications(notifications);

    res.status(201).json({
      status: 'success',
      message: `Processed ${result.totalProcessed} notifications. ${result.successful} successful, ${result.failed} failed`,
      data: result
    });

  } catch (error) {
    logger.error('Error in createBulkNotifications:', error);
    throw new AppError(error.message || 'Error creating bulk notifications', 500);
  }
});

// Cleanup expired notifications (Admin only)
exports.cleanupExpiredNotifications = asyncHandler(async (req, res) => {
  try {
    const result = await NotificationService.cleanupExpiredNotifications();

    res.status(200).json({
      status: 'success',
      message: `Cleaned up ${result.data.deletedCount} expired notifications`,
      data: result.data
    });

  } catch (error) {
    logger.error('Error in cleanupExpiredNotifications:', error);
    throw new AppError(error.message || 'Error cleaning up expired notifications', 500);
  }
});
