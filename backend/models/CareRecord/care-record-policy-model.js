const mongoose = require('mongoose');

const careRecordPolicySchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true },
    version: { type: String, required: true, default: '1' },
    noteRequiredForApprove: { type: Boolean, default: true },
    lateThresholdHours: { type: Number, default: 24, min: 1 },
    overdueThresholdHours: { type: Number, default: 48, min: 1 },
    minNoteContentLength: { type: Number, default: 20, min: 1 },
    maxShiftHours: { type: Number, default: 16, min: 1 },
    breakOverlapAllowed: { type: Boolean, default: false },
    reminderIntervalsHours: { type: [Number], default: [0, 12, 24] },
    quietHours: {
      startHour: { type: Number, default: 21, min: 0, max: 23 },
      endHour: { type: Number, default: 7, min: 0, max: 23 },
    },
    /** NDIS reportable incident SLA hours by severity (configurable bootstrap). */
    incidentSlaHours: {
      low: { type: Number, default: 72 },
      medium: { type: Number, default: 48 },
      high: { type: Number, default: 24 },
      critical: { type: Number, default: 12 },
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'care_record_policy' },
);

module.exports = mongoose.model('CareRecordPolicy', careRecordPolicySchema);
