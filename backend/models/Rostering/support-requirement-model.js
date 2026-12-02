const mongoose = require('mongoose');

const supportRequirementSchema = new mongoose.Schema(
  {
    participantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    supportTypes: [{ type: String, trim: true, maxlength: 80 }],
    requiredSkills: [{ type: String, trim: true, maxlength: 80 }],
    preferredWorkerAttributes: {
      languages: [{ type: String, trim: true, maxlength: 40 }],
      genderPreference: { type: String, trim: true, maxlength: 40 },
      continuityTarget: { type: Number, min: 0, max: 100 },
    },
    preferredLocations: [{ type: String, trim: true, maxlength: 120 }],
    schedulingPreferences: {
      preferredDays: [{ type: String, trim: true, maxlength: 16 }],
      preferredTimeRanges: [
        {
          startTime: { type: String, maxlength: 8 },
          endTime: { type: String, maxlength: 8 },
        },
      ],
    },
    active: { type: Boolean, default: true },
    createdByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'roster_support_requirements' },
);

supportRequirementSchema.index({ participantId: 1, active: 1 });

module.exports = mongoose.model('SupportRequirement', supportRequirementSchema);
