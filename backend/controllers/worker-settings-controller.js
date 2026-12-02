const asyncHandler = require('express-async-handler');
const WorkerProfile = require('../models/worker-profile-model');
const AppError = require('../utils/appError');
const {
  mergeWorkerNotificationPreferences,
  deepMerge,
  DEFAULT_WORKER_NOTIFICATIONS,
} = require('../services/workerNotificationPreferences');

exports.getNotifications = asyncHandler(async (req, res) => {
  const profile = await WorkerProfile.findOne({ user: req.user._id })
    .select('notificationPreferences')
    .lean();
  if (!profile) throw new AppError('Worker profile not found', 404);

  res.json({
    success: true,
    data: {
      notificationPreferences: mergeWorkerNotificationPreferences(
        profile.notificationPreferences,
      ),
    },
  });
});

exports.updateNotifications = asyncHandler(async (req, res) => {
  const body = req.body?.notificationPreferences || req.body || {};
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Invalid notification preferences payload', 400);
  }

  const profile = await WorkerProfile.findOne({ user: req.user._id });
  if (!profile) throw new AppError('Worker profile not found', 404);

  const current = mergeWorkerNotificationPreferences(profile.notificationPreferences);
  const updated = deepMerge(current, body);
  updated.updatedAt = new Date();
  // Never allow unknown top-level keys to wipe defaults silently
  profile.notificationPreferences = mergeWorkerNotificationPreferences(updated);
  await profile.save();

  res.json({
    success: true,
    message: 'Notification preferences updated',
    data: {
      notificationPreferences: mergeWorkerNotificationPreferences(
        profile.notificationPreferences,
      ),
      defaults: DEFAULT_WORKER_NOTIFICATIONS,
    },
  });
});
