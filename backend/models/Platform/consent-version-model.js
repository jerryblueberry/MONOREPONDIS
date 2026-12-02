const mongoose = require('mongoose');

/**
 * Consent version registry (Phase 4).
 * ClientProfile.consents.consentVersion should match an active/current version code.
 */
const consentVersionSchema = new mongoose.Schema(
  {
    version: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 64,
    },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    summary: { type: String, trim: true, maxlength: 2000, default: '' },
    body: { type: String, trim: true, maxlength: 50000, default: '' },
    effectiveFrom: { type: Date, required: true },
    effectiveTo: { type: Date },
    isCurrent: { type: Boolean, default: false, index: true },
    publishedAt: Date,
    publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'consent_versions' },
);

consentVersionSchema.index({ effectiveFrom: -1 });

module.exports = mongoose.model('ConsentVersion', consentVersionSchema);
