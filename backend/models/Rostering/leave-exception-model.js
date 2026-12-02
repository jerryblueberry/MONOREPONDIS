const mongoose = require('mongoose');

const leaveExceptionSchema = new mongoose.Schema(
  {
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    startAt: { type: Date, required: true, index: true },
    endAt: { type: Date, required: true },
    type: {
      type: String,
      enum: ['UNAVAILABLE', 'LEAVE', 'PUBLIC_HOLIDAY'],
      default: 'UNAVAILABLE',
    },
    reason: { type: String, maxlength: 200 },
    region: { type: String, maxlength: 40 },
    createdByRole: {
      type: String,
      enum: ['admin', 'worker'],
      default: 'worker',
    },
    createdById: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'roster_leave_exceptions' },
);

leaveExceptionSchema.index({ workerId: 1, startAt: 1, endAt: 1 });

module.exports = mongoose.model('LeaveException', leaveExceptionSchema);
