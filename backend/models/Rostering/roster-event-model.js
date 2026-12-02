const mongoose = require('mongoose');

/**
 * Append-only roster audit trail. Never update or delete via application APIs.
 */
const rosterEventSchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    actorRole: {
      type: String,
      enum: ['admin', 'worker', 'client', 'system'],
      required: true,
    },
    entityType: {
      type: String,
      enum: [
        'RosterShift',
        'ShiftOffer',
        'ShiftAssignment',
        'ServiceRelationship',
        'SupportRequirement',
        'DoNotMatch',
        'LeaveException',
        'RosterChangeRequest',
      ],
      required: true,
      index: true,
    },
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    action: { type: String, required: true, maxlength: 64, index: true },
    beforeStatus: { type: String, maxlength: 64 },
    afterStatus: { type: String, maxlength: 64 },
    reasonCode: { type: String, maxlength: 64 },
    reasonText: { type: String, maxlength: 500 },
    requestId: { type: String, maxlength: 128, index: true },
    meta: { type: mongoose.Schema.Types.Mixed },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'roster_events',
  },
);

rosterEventSchema.index({ createdAt: -1 });
rosterEventSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });

rosterEventSchema.pre(['findOneAndUpdate', 'updateOne', 'updateMany'], function blockUpdates(next) {
  next(new Error('RosterEvent is append-only'));
});

rosterEventSchema.pre('findOneAndDelete', function blockDeletes(next) {
  next(new Error('RosterEvent is append-only'));
});

module.exports = mongoose.model('RosterEvent', rosterEventSchema);
