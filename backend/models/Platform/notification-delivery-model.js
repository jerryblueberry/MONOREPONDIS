const mongoose = require('mongoose');
const { DELIVERY_STATUS, CHANNELS } = require('../../constants/documentExpiry');

const notificationDeliverySchema = new mongoose.Schema(
  {
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'DocumentExpiryEvent', index: true },
    channel: { type: String, enum: Object.values(CHANNELS), required: true },
    recipientUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recipientEmail: { type: String },
    status: {
      type: String,
      enum: Object.values(DELIVERY_STATUS),
      default: DELIVERY_STATUS.QUEUED,
      index: true,
    },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    nextAttemptAt: { type: Date, default: Date.now, index: true },
    lockedUntil: { type: Date },
    lockOwner: { type: String },
    provider: { type: String, default: 'smtp' },
    providerMessageId: { type: String },
    lastAttemptAt: { type: Date },
    sentAt: { type: Date },
    error: { type: String },
    payload: {
      subject: String,
      title: String,
      body: String,
      templateKey: String,
      portalPath: String,
      meta: mongoose.Schema.Types.Mixed,
    },
  },
  { timestamps: true },
);

notificationDeliverySchema.index({ status: 1, nextAttemptAt: 1 });
notificationDeliverySchema.index({ status: 1, lockedUntil: 1 });

module.exports = mongoose.model('NotificationDelivery', notificationDeliverySchema);
