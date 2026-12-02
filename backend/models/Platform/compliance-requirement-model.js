const mongoose = require('mongoose');

/**
 * Service/jurisdiction-specific compliance requirements (Phase 4).
 * Consumed by evaluateWorkerEligibility when serviceType/jurisdiction are passed.
 */
const complianceRequirementSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 64,
    },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    serviceType: { type: String, required: true, trim: true, lowercase: true, index: true },
    jurisdiction: { type: String, required: true, trim: true, uppercase: true, index: true },
    requireNdisScreening: { type: Boolean, default: false },
    requirePoliceCheck: { type: Boolean, default: false },
    requireWwcc: { type: Boolean, default: false },
    requiredCertificationTypeIds: [
      { type: mongoose.Schema.Types.ObjectId, ref: 'CertificationType' },
    ],
    severity: {
      type: String,
      enum: ['blocker', 'warning'],
      default: 'blocker',
    },
    active: { type: Boolean, default: true, index: true },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'compliance_requirements' },
);

complianceRequirementSchema.index(
  { code: 1, serviceType: 1, jurisdiction: 1 },
  { unique: true },
);

module.exports = mongoose.model('ComplianceRequirement', complianceRequirementSchema);
