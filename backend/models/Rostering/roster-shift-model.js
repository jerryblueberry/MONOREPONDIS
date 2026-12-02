const mongoose = require('mongoose');
const {
  SHIFT_STATUS,
  SHIFT_TYPE,
  DEFAULT_TIMEZONE,
  REQUIRED_WORKERS_MVP,
} = require('../../constants/rostering');

const rosterShiftSchema = new mongoose.Schema(
  {
    participantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    serviceType: { type: String, required: true, trim: true, maxlength: 80 },
    shiftType: {
      type: String,
      enum: Object.values(SHIFT_TYPE),
      default: SHIFT_TYPE.STANDARD,
    },
    requiredWorkers: { type: Number, default: REQUIRED_WORKERS_MVP, min: 1, max: 1 },
    startAt: { type: Date, required: true, index: true },
    endAt: { type: Date, required: true },
    timezone: { type: String, default: DEFAULT_TIMEZONE, maxlength: 64 },
    localStart: { type: String, maxlength: 32 },
    location: {
      address: { type: String, maxlength: 240 },
      suburb: { type: String, maxlength: 120 },
      latitude: { type: Number, min: -90, max: 90 },
      longitude: { type: Number, min: -180, max: 180 },
    },
    requiredSkills: [{ type: String, trim: true, maxlength: 80 }],
    status: {
      type: String,
      enum: Object.values(SHIFT_STATUS),
      default: SHIFT_STATUS.OPEN,
      index: true,
    },
    recurrenceTemplateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecurringShiftTemplate',
      default: null,
      index: true,
    },
    occurrenceKey: { type: String, maxlength: 128, sparse: true },
    currentAssignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ShiftAssignment',
      default: null,
    },
    handoverNotes: { type: String, maxlength: 4000, default: '' },
    instructions: { type: String, maxlength: 4000, default: '' },
    supportCategory: { type: String, maxlength: 120 },
    supportItemCode: { type: String, maxlength: 40 },
    version: { type: Number, default: 1 },
    createdByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    cancelledAt: { type: Date },
    cancelledByRole: { type: String, enum: ['admin', 'worker', 'client', 'system'] },
    cancellationReasonCode: { type: String, maxlength: 64 },
    cancellationReasonText: { type: String, maxlength: 500 },
    lateCancel: { type: Boolean, default: false },
    billableCancel: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'roster_shifts' },
);

rosterShiftSchema.index({ participantId: 1, startAt: 1 });
rosterShiftSchema.index({ status: 1, startAt: 1 });
rosterShiftSchema.index(
  { recurrenceTemplateId: 1, localStart: 1 },
  {
    unique: true,
    partialFilterExpression: {
      recurrenceTemplateId: { $type: 'objectId' },
      localStart: { $type: 'string' },
    },
  },
);

module.exports = mongoose.model('RosterShift', rosterShiftSchema);
