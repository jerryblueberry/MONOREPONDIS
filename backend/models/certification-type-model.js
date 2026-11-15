const mongoose = require('mongoose');

const certificationTypeSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true
  },
  requiredFields: [{
    type: String,
    enum: ['number', 'issuedDate', 'expiryDate', 'issuer','licenseNo','workerScreeningId','dateOfCompletion','policeRefNo', 'state', 'subclass', 'visaConditions', 'workRights', 'country','degree','insuranceType']
  }],
  numberPattern: String,
  hasExpiryDate: {
    type: Boolean,
    default: true
  },
  defaultExpiryPeriod: Number,
  documentRequired: {
    type: Boolean,
    default: true
  },
  category: {
    type: String,
    enum: ['Identity','Education', 'Professional', 'Background Check', 'Training', 'Insurance', 'Visa', 'Citizenship', 'Other'],
    required: true
  },
  isEducation:{
    type:Boolean,
    default:false,
  },
  educationSetting:{
    degreeOptions:[String], // Optional predefined options - users can add custom degrees
  },
  isVisa: {
    type: Boolean,
    default: false
  },
  visaSettings: {
    subclassOptions: [String],
    requiresWorkRights: {
      type: Boolean,
      default: true
    },
    requiresConditions: {
      type: Boolean,
      default: true
    },
    allowedCountries: [String] // ISO country codes for visa holders
  },
  // New fields for citizenship/identity handling
  isCitizenshipProof: {
    type: Boolean,
    default: false
  },
  // Onboarding / completeness gates (used by worker-profile pre-save + calculateProfileCompleteness)
  isMandatory: {
    type: Boolean,
    default: false,
  },
  isResidencyProof: {
    type: Boolean,
    default: false,
  },
  isRequiredForTemporaryResidents: {
    type: Boolean,
    default: false,
  },
  isRequiredForOtherResidencyStatus: {
    type: Boolean,
    default: false,
  },
  // Matching / NDIS-market screening flags
  isNdisWorkerScreening: {
    type: Boolean,
    default: false,
  },
  isPoliceCheck: {
    type: Boolean,
    default: false,
  },
  isWwcc: {
    type: Boolean,
    default: false,
  },
  acceptableFor: {
    type: String,
    enum: ['Citizens', 'PermanentResidents', 'AllResidents', 'Foreigners','NZCitizens'],
    default: 'AllResidents'
  },
  description: String,
  instructions: String
}, { 
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Custom validation for Insurance category
certificationTypeSchema.pre('validate', function(next) {
  if (this.category === 'Insurance') {
    if (!this.requiredFields.includes('insuranceType')) {
      return next(new Error("'insuranceType' must be included in requiredFields for Insurance category"));
    }
  }
  next();
});

// Add indexes
certificationTypeSchema.index({ category: 1 });
certificationTypeSchema.index({ isVisa: 1 });
certificationTypeSchema.index({ isCitizenshipProof: 1 });
certificationTypeSchema.index({ isMandatory: 1 });
certificationTypeSchema.index({ isResidencyProof: 1 });
certificationTypeSchema.index({ isNdisWorkerScreening: 1 });
certificationTypeSchema.index({ isPoliceCheck: 1 });
certificationTypeSchema.index({ isWwcc: 1 });
module.exports = mongoose.model('CertificationType', certificationTypeSchema);