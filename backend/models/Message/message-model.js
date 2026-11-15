const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ClientConversation',
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    readAt: { type: Date },
  },
  { timestamps: true, collection: 'client_messages' },
);

messageSchema.index({ conversationId: 1, createdAt: 1 });

module.exports = mongoose.model('ClientMessage', messageSchema);
