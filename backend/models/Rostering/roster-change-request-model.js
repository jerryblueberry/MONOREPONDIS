const mongoose = require('mongoose');

const rosterChangeRequestSchema = new mongoose.Schema(
  {
    shiftId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RosterShift',
      required: true,
      index: true,
    },
    requestedById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    requestedByRole: {
      type: String,
      enum: ['worker', 'client'],
      required: true,
    },
    requestType: {
      type: String,
      enum: ['CANCEL', 'RESCHEDULE', 'REPLACE_WORKER', 'OTHER'],
      required: true,
    },
    reasonCode: { type: String, required: true, maxlength: 64 },
    reasonText: { type: String, maxlength: 500 },
    status: {
      type: String,
      enum: ['OPEN', 'APPROVED', 'REJECTED', 'WITHDRAWN'],
      default: 'OPEN',
      index: true,
    },
    resolvedByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: { type: Date },
  },
  { timestamps: true, collection: 'roster_change_requests' },
);

module.exports = mongoose.model('RosterChangeRequest', rosterChangeRequestSchema);
