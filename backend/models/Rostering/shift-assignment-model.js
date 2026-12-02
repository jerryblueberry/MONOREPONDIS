const mongoose = require('mongoose');
const { ASSIGNMENT_STATUS } = require('../../constants/rostering');

const eligibilityCheckSchema = new mongoose.Schema(
  {
    checkName: { type: String, required: true, maxlength: 80 },
    passed: { type: Boolean, required: true },
    evaluatedAt: { type: Date, required: true },
  },
  { _id: false },
);

const shiftAssignmentSchema = new mongoose.Schema(
  {
    shiftId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RosterShift',
      required: true,
      index: true,
    },
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    offerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ShiftOffer',
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(ASSIGNMENT_STATUS),
      default: ASSIGNMENT_STATUS.PENDING_ADMIN_APPROVAL,
      index: true,
    },
    acceptedAt: { type: Date, required: true },
    approvedAt: { type: Date, default: null },
    approvedByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    confirmedAt: { type: Date, default: null },
    rejectedAt: { type: Date, default: null },
    rejectionReasonCode: { type: String, maxlength: 64 },
    rejectionReasonText: { type: String, maxlength: 500 },
    cancelledAt: { type: Date, default: null },
    cancellationReasonCode: { type: String, maxlength: 64 },
    eligibilitySnapshot: { type: [eligibilityCheckSchema], default: [] },
    version: { type: Number, default: 1 },
    approveIdempotencyKey: { type: String, maxlength: 128 },
    rejectIdempotencyKey: { type: String, maxlength: 128 },
  },
  { timestamps: true, collection: 'roster_shift_assignments' },
);

shiftAssignmentSchema.index({ workerId: 1, status: 1 });
shiftAssignmentSchema.index(
  { shiftId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: ASSIGNMENT_STATUS.CONFIRMED },
    name: 'unique_confirmed_assignment_per_shift',
  },
);
shiftAssignmentSchema.index(
  { approveIdempotencyKey: 1 },
  { unique: true, partialFilterExpression: { approveIdempotencyKey: { $type: 'string' } } },
);
shiftAssignmentSchema.index(
  { rejectIdempotencyKey: 1 },
  { unique: true, partialFilterExpression: { rejectIdempotencyKey: { $type: 'string' } } },
);

module.exports = mongoose.model('ShiftAssignment', shiftAssignmentSchema);
