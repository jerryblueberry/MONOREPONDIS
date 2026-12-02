const mongoose = require('mongoose');
const { EVENT_TYPES, CHANNELS } = require('../../constants/documentExpiry');

const documentExpiryEventSchema = new mongoose.Schema(
  {
    idempotencyKey: { type: String, required: true, unique: true },
    eventType: {
      type: String,
      enum: Object.values(EVENT_TYPES),
      required: true,
      index: true,
    },
    workerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    workerProfileId: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkerProfile', required: true },
    certPath: { type: String, enum: ['certifications', 'otherCertifications'], required: true },
    certId: { type: String, required: true, index: true },
    documentTitle: { type: String, maxlength: 200 },
    threshold: { type: Number, required: true },
    expiryDate: { type: Date },
    daysRemaining: { type: Number },
    mandatory: { type: Boolean, default: false },
    recipientUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recipientRole: { type: String, enum: ['worker', 'admin'], required: true },
    channels: [{ type: String, enum: Object.values(CHANNELS) }],
    status: {
      type: String,
      enum: ['CREATED', 'DISPATCHED', 'CANCELLED'],
      default: 'CREATED',
      index: true,
    },
    metadata: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true },
);

documentExpiryEventSchema.index({ workerProfileId: 1, createdAt: -1 });
documentExpiryEventSchema.index({ recipientUserId: 1, createdAt: -1 });

module.exports = mongoose.model('DocumentExpiryEvent', documentExpiryEventSchema);
