const mongoose = require('mongoose');
const { DEFAULT_TIMEZONE } = require('../../constants/rostering');

const recurringShiftTemplateSchema = new mongoose.Schema(
  {
    participantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    daysOfWeek: [{ type: String, maxlength: 16 }],
    startTime: { type: String, required: true, maxlength: 8 },
    endTime: { type: String, required: true, maxlength: 8 },
    timezone: { type: String, default: DEFAULT_TIMEZONE, maxlength: 64 },
    serviceType: { type: String, required: true, maxlength: 80 },
    location: {
      address: { type: String, maxlength: 240 },
      suburb: { type: String, maxlength: 120 },
    },
    requiredSkills: [{ type: String, maxlength: 80 }],
    effectiveFrom: { type: Date, required: true },
    effectiveUntil: { type: Date },
    generationStatus: {
      type: String,
      enum: ['ACTIVE', 'PAUSED', 'ENDED'],
      default: 'ACTIVE',
      index: true,
    },
    createdByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'roster_recurring_templates' },
);

module.exports = mongoose.model('RecurringShiftTemplate', recurringShiftTemplateSchema);
