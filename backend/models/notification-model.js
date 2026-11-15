const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  recipient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  type: {
    type: String,
    enum: [
      'application-status',
      'job-update',
      'message',
      'document-verification',
      'system',
      'payment',
      'certificate-expiry',
      'certificate-status',
      'timesheet-update',
      'progress-note-update',
    ],
    required: true
  },
  title: {
    type: String,
    required: true,
    maxlength: 200
  },
  message: {
    type: String,
    required: true,
    maxlength: 1000
  },
  relatedResource: {
    resourceType: {
      type: String,
      enum: ['job', 'application', 'profile', 'message', 'payment', 'timesheet', 'progressNote', null]
    },
    resourceId: mongoose.Schema.Types.ObjectId
  },
  read: {
    type: Boolean,
    default: false
  },
  priority: {
    type: String,
    enum: ['low', 'normal', 'high', 'urgent'],
    default: 'normal',
    index: true
  },
  // For future WebSocket/Push integration
  deliveryStatus: {
    type: String,
    enum: ['pending', 'delivered', 'failed'],
    default: 'pending'
  },
  // Metadata for analytics
  metadata: {
    source: {
      type: String,
      enum: ['admin', 'system', 'automated'],
      default: 'system'
    },
    action: String, // e.g., 'certification_verified', 'profile_updated'
    adminId: mongoose.Schema.Types.ObjectId // Who triggered the notification
  },
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 60*24*60*60 // Notifications expire after 60 days
  },
  readAt: {
    type: Date,
    index: true
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Compound indexes for optimal query performance
notificationSchema.index({ recipient: 1, read: 1, createdAt: -1 }); // Main query index
notificationSchema.index({ recipient: 1, createdAt: -1 }); // For recent notifications
notificationSchema.index({ recipient: 1, type: 1, createdAt: -1 }); // For type-specific queries
notificationSchema.index({ read: 1, createdAt: -1 }); // For cleanup operations
// Fast unread-count path: only indexes unread docs per recipient
notificationSchema.index(
  { recipient: 1, createdAt: -1 },
  { partialFilterExpression: { read: false }, name: 'recipient_unread_createdAt' }
);

// Virtual for time since creation
notificationSchema.virtual('timeAgo').get(function() {
  const now = new Date();
  const diff = now - this.createdAt;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  
  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (minutes > 0) return `${minutes}m ago`;
  return 'Just now';
});

// Pre-save middleware to set readAt when marked as read
notificationSchema.pre('save', function(next) {
  if (this.isModified('read') && this.read && !this.readAt) {
    this.readAt = new Date();
  }
  next();
});

const toObjectId = (value) => {
  if (!value) return value;
  if (value instanceof mongoose.Types.ObjectId) return value;
  if (mongoose.Types.ObjectId.isValid(value)) {
    return new mongoose.Types.ObjectId(value);
  }
  return value;
};

// Static method to get unread count efficiently
notificationSchema.statics.getUnreadCount = function(userId) {
  return this.countDocuments({
    recipient: toObjectId(userId),
    read: false,
  });
};

// Static method to get recent notifications (last 7 days)
notificationSchema.statics.getRecentNotifications = function(userId, limit = 20) {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  return this.find({
    recipient: toObjectId(userId),
    createdAt: { $gte: sevenDaysAgo }
  })
  .sort({ createdAt: -1 })
  .limit(limit)
  .select('_id title message type read priority createdAt')
  .lean();
};

module.exports = mongoose.model('Notification', notificationSchema);