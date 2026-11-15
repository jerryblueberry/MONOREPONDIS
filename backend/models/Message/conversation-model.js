const mongoose = require('mongoose');

/**
 * Minimal workforce messaging thread between a client and an optional worker.
 * Created from the client Messages portal; can later attach to jobs.
 */
const conversationSchema = new mongoose.Schema(
  {
    clientUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    workerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
    },
    subject: {
      type: String,
      trim: true,
      maxlength: 200,
      default: 'Support conversation',
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    lastMessagePreview: {
      type: String,
      trim: true,
      maxlength: 280,
    },
    archivedAt: { type: Date },
  },
  { timestamps: true, collection: 'client_conversations' },
);

conversationSchema.index({ clientUserId: 1, lastMessageAt: -1 });
conversationSchema.index({ workerUserId: 1, lastMessageAt: -1 });

module.exports = mongoose.model('ClientConversation', conversationSchema);
