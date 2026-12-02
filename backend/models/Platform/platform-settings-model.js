const mongoose = require('mongoose');

/**
 * Singleton platform governance settings (Phase 4).
 * Distinct from CareRecordPolicy — covers retention, legal hold, matching gates.
 */
const platformSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true },
    version: { type: String, required: true, default: '1' },
    retention: {
      clientProfileDays: { type: Number, default: 2555, min: 30 }, // ~7y
      workerProfileDays: { type: Number, default: 2555, min: 30 },
      auditLogDays: { type: Number, default: 2555, min: 90 },
      softDeletedDays: { type: Number, default: 365, min: 30 },
    },
    legalHold: {
      enabled: { type: Boolean, default: false },
      notes: { type: String, trim: true, maxlength: 2000, default: '' },
    },
    matching: {
      enforceEligibilityOnBrowse: { type: Boolean, default: true },
      enforceEligibilityOnApply: { type: Boolean, default: true },
    },
    /** Display-only; platform is not a statutory NDIS incident reporter. */
    incidents: {
      platformIsNotNdisReporter: { type: Boolean, default: true },
      disclaimer:
        {
          type: String,
          default:
            'This incidents register supports internal operational follow-up. It does not satisfy NDIS Commission reportable-incident obligations.',
        },
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'platform_settings' },
);

module.exports = mongoose.model('PlatformSettings', platformSettingsSchema);
