const mongoose = require('mongoose');
const validator = require('validator');

const workerProfileSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },

    // ═══════════════════════════════════════════════════════════════════════════════
    // DENORMALIZED USER DATA (for search optimization)
    // ═══════════════════════════════════════════════════════════════════════════════
    // Synced from User model for fast search without populate
    // Updated via pre-save hook when user data changes
    firstName: {
      type: String,
      trim: true,
      maxlength: [50, 'First name cannot be longer than 50 characters'],
    },
    lastName: {
      type: String,
      trim: true,
      maxlength: [50, 'Last name cannot be longer than 50 characters'],
    },

    biography: {
      type: String,
      trim: true,
      maxlength: [5000, 'Biography cannot be longer than 5000 characters'],
    },
    skillTags: [
      {
        type: String,
        trim: true,
      },
    ],
    expectedHourlyRate: {
      type: Number,
      required: true,
      min: [20, 'Hourly rate must be at least $20'],
      max: [100, 'Hourly rate cannot exceed $100'],
    },

    languages: [
      {
        language: {
          type: String,
          required: [true, 'Language name is required'],
          trim: true,
        },
        proficiency: {
          type: String,
          required: [true, 'Proficiency level is required'],
          enum: ['basic', 'conversational', 'fluent', 'native'],
          default: 'fluent',
        },
      },
    ],

    availability: {
      // weeklySchedule: [
      //   {
      //     day: {
      //       type: String,
      //       enum: [
      //         'Monday',
      //         'Tuesday',
      //         'Wednesday',
      //         'Thursday',
      //         'Friday',
      //         'Saturday',
      //         'Sunday',
      //       ],
      //     },
      //     slots: [
      //       {
      //         type: String,
      //         enum: ['morning', 'afternoon', 'evening', 'night'],
      //       },
      //     ],
      //   },
      // ],
      kmWillingToTravel:{
        type:Number,
        min: 1,
        max: 100,
      },
      suburb:{
        type:String,
        trim: true,
      },
      // Geo point for radius matching (optional until geocoded).
      // Do not default type to Point — { type: 'Point' } without coordinates
      // breaks the sparse 2dsphere index on save.
      location: {
        type: {
          type: String,
          enum: ['Point'],
        },
        coordinates: {
          type: [Number], // [lng, lat]
        },
      },
      customTimeSlots: [
        {
          dayOfWeek: {
            type: String,
            enum: [
              'Monday',
              'Tuesday',
              'Wednesday',
              'Thursday',
              'Friday',
              'Saturday',
              'Sunday',
            ],
          },
          startTime: String,
          endTime: String,
          _id: false,
        },
      ],
      holidaySelections: [
        {
          holidayId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'UpcomingHoliday',
          },
          selected: {
            type: Boolean,
            default: false,
          },
          note: {
            type: String,
            trim: true,
            default: '',
          },
          _id: false,
        },
      ],
    },

    residencyStatus: {
      type: String,
      enum: [
        'Citizen',
        'NZCitizen',
        'PermanentResident',
        'StudentVisa',
        'TemporaryGraduateVisa',
        'TSS',
        'BridgingVisa',
        'OtherTemporaryVisa',
        'WorkingHoliday',
        'TemporaryVisa',
        'Other',
      ],
    },
    otherCertifications:[
      {
        certificationTitle:{
          type:String,
        },
        issuedDate: { type: Date },
        expiryDate: { type: Date },
        documentKey: { type: String, index: true },
        verificationAxis: {
          type: String,
          enum: ['UPLOADED', 'PENDING_REVIEW', 'VERIFIED', 'REJECTED', 'REPLACEMENT_REQUIRED'],
        },
        expiryStatus: {
          type: String,
          enum: ['NO_EXPIRY', 'DATE_REQUIRED', 'VALID', 'EXPIRING_SOON', 'EXPIRING_URGENT', 'EXPIRED'],
        },
        expiryEvaluatedAt: { type: Date },
        daysRemaining: { type: Number },
        replacementFor: { type: String },
        supersededAt: { type: Date },
        supersededBy: { type: String },
        documents: [
          {
            url: {
              type: String,
              required: [true, 'Document URL is required'],
            },
            publicId: {
              type: String,
              required: [true, 'Cloudinary public ID is required'],
            },
            fileName: {
              type: String,
              required: [true, 'File name is required'],
            },
            fileType: {
              type: String,
              required: [true, 'File type is required'],
              enum: ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'],
            },
            fileSize: {
              type: Number,
              validate: {
                validator: function (value) {
                  return !value || value <= 5242880; // 5MB limit
                },
                message: 'File size cannot exceed 5MB',
              },
            },
            uploadedAt: {
              type: Date,
              default: Date.now,
            },
            
          },
        ],
        number: { type: String },
        issuer: { type: String },
        verificationStatus: {
          type: String,
          enum: ['Pending', 'Verified', 'Rejected', 'Expiring Soon', 'Expired'],
          default: 'Pending',
        },
        verifiedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
        verificationDate: Date,
        rejectionReason: String,
        lastOcrReviewId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'DocumentIntelligenceReview',
        },
        lastOcrDocumentId: { type: String },
        lastOcrAt: { type: Date },
      },
    ],

    certifications: [
      {
        certificationType: {
          type: mongoose.Schema.Types.ObjectId, // Reference to CertificationType
          ref: 'CertificationType',
        },
        number: {
          type: String,
          validate: {
            validator: async function (value) {
              if (!this.certificationType) return true;

              try {
                const certType = await mongoose
                  .model('CertificationType')
                  .findById(this.certificationType);
                if (!certType) return true;

                return !certType.requiredFields.includes('number') || !!value;
              } catch (error) {
                console.error(
                  'Validation error for certification number:',
                  error
                );
                return true; // Allow validation to pass if there's an error fetching cert type
              }
            },
            message: 'Number is required for this certification type',
          },
        },
        issuer: {
          type: String,
          validate: {
            validator: async function (value) {
              if (!this.certificationType) return true;

              try {
                const certType = await mongoose
                  .model('CertificationType')
                  .findById(this.certificationType);
                if (!certType) return true;

                return !certType.requiredFields.includes('issuer') || !!value;
              } catch (error) {
                console.error(
                  'Validation error for certification issuer:',
                  error
                );
                return true;
              }
            },
            message: 'Issuer is required for this certification type',
          },
        },
        state: {
          type: String,
          enum: ['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'],
          validate: {
            validator: async function (value) {
              if (!this.certificationType) return true;

              try {
                const certType = await mongoose
                  .model('CertificationType')
                  .findById(this.certificationType);
                if (!certType) return true;

                return !certType.requiredFields.includes('state') || !!value;
              } catch (error) {
                console.error(
                  'Validation error for certification state:',
                  error
                );
                return true;
              }
            },
            message: 'State is required for this certification type',
          },
        },
        issuedDate: {
          type: Date,
          validate: {
            validator: async function (value) {
              if (!this.certificationType) return true;

              try {
                const certType = await mongoose
                  .model('CertificationType')
                  .findById(this.certificationType);
                if (!certType) return true;

                return (
                  !certType.requiredFields.includes('issuedDate') || !!value
                );
              } catch (error) {
                console.error(
                  'Validation error for certification issuedDate:',
                  error
                );
                return true;
              }
            },
            message: 'Issue Date is required for this certification type',
          },
        },

        expiryDate: {
          type: Date,
          validate: [
            {
              validator: async function (value) {
                if (!this.certificationType) return true;

                try {
                  const certType = await mongoose
                    .model('CertificationType')
                    .findById(this.certificationType);
                  if (!certType) return true;

                  return (
                    !certType.requiredFields.includes('expiryDate') || !!value
                  );
                } catch (error) {
                  console.error(
                    'Validation error for certification expiryDate:',
                    error
                  );
                  return true;
                }
              },
              message: 'Expiry date is required for this certification type',
            },
            {
              validator: function (value) {
                if (!value || !this.issuedDate) return true;
                return value > this.issuedDate;
              },
              message: 'Expiry date must be after issued date',
            },
          ],
        },
        degree: {
          type: [String],
          validate: {
            validator: async function (value) {
              if (!this.certificationType) return true;
              try {
                const certType = await mongoose
                  .model('CertificationType')
                  .findById(this.certificationType);
                if (!certType) return true;
                if (!certType.isEducation) return true;
                // Must be a non-empty array if required
                return !certType.requiredFields.includes('degree') || (Array.isArray(value) && value.length > 0 && value.every(deg => deg && deg.trim().length > 0));
              } catch (error) {
                console.error('Validation error for certification degree:', error);
                return true;
              }
            },
            message: 'At least one degree is required for education certifications',
          },
        },
        // Additional required fields for various certification types
        subclass: {
          type: String,
          validate: {
            validator: async function (value) {
              if (!this.certificationType) return true;
              try {
                const certType = await mongoose
                  .model('CertificationType')
                  .findById(this.certificationType);
                if (!certType) return true;
                return !certType.requiredFields.includes('subclass') || !!value;
              } catch (error) {
                console.error('Validation error for certification subclass:', error);
                return true;
              }
            },
            message: 'Subclass is required for this certification type',
          },
        },
        visaConditions: {
          type: String,
          validate: {
            validator: async function (value) {
              if (!this.certificationType) return true;
              try {
                const certType = await mongoose
                  .model('CertificationType')
                  .findById(this.certificationType);
                if (!certType) return true;
                return !certType.requiredFields.includes('visaConditions') || !!value;
              } catch (error) {
                console.error('Validation error for certification visaConditions:', error);
                return true;
              }
            },
            message: 'Visa conditions are required for this certification type',
          },
        },
        workRights: { 
          type: String,
          validate: {
            validator: async function (value) {
              if (!this.certificationType) return true;
              try {
                const certType = await mongoose
                  .model('CertificationType')
                  .findById(this.certificationType);
                if (!certType) return true;
                return !certType.requiredFields.includes('workRights') || !!value;
              } catch (error) {
                console.error('Validation error for certification workRights:', error);
                return true;
              }
            },
            message: 'Work rights are required for this certification type',
          },
        },
        country: {
          type: String,
          validate: {
            validator: async function (value) {
              if (!this.certificationType) return true;
              try {
                const certType = await mongoose
                  .model('CertificationType')
                  .findById(this.certificationType);
                if (!certType) return true;
                return !certType.requiredFields.includes('country') || !!value;
              } catch (error) {
                console.error('Validation error for certification country:', error);
                return true;
              }
            },
            message: 'Country is required for this certification type',
          },
        },
        licenseNo: {
          type: String,
          validate: {
            validator: async function (value) {
              if (!this.certificationType) return true;
              try {
                const certType = await mongoose
                  .model('CertificationType')
                  .findById(this.certificationType);
                if (!certType) return true;
                return !certType.requiredFields.includes('licenseNo') || !!value;
              } catch (error) {
                console.error('Validation error for certification licenseNo:', error);
                return true;
              }
            },
            message: 'License number is required for this certification type',
          },
        },
        workerScreeningId: {
          type: String,
          validate: {
            validator: async function (value) {
              if (!this.certificationType) return true;
              try {
                const certType = await mongoose
                  .model('CertificationType')
                  .findById(this.certificationType);
                if (!certType) return true;
                return !certType.requiredFields.includes('workerScreeningId') || !!value;
              } catch (error) {
                console.error('Validation error for certification workerScreeningId:', error);
                return true;
              }
            },
            message: 'NDIS Worker Screening ID is required for this certification type',
          },
        },
        dateOfCompletion: {
          type: Date,
          validate: {
            validator: async function (value) {
              if (!this.certificationType) return true;
              try {
                const certType = await mongoose
                  .model('CertificationType')
                  .findById(this.certificationType);
                if (!certType) return true;
                return !certType.requiredFields.includes('dateOfCompletion') || !!value;
              } catch (error) {
                console.error('Validation error for certification dateOfCompletion:', error);
                return true;
              }
            },
            message: 'Date of completion is required for this certification type',
          },
        },
        policeRefNo: {
          type: String,
          validate: {
            validator: async function (value) {
              if (!this.certificationType) return true;
              try {
                const certType = await mongoose
                  .model('CertificationType')
                  .findById(this.certificationType);
                if (!certType) return true;
                return !certType.requiredFields.includes('policeRefNo') || !!value;
              } catch (error) {
                console.error('Validation error for certification policeRefNo:', error);
                return true;
              }
            },
            message: 'Australian Federal Police Reference ID is required for this certification type',
          },
        },
        // Add insuranceType field (array of strings)
        insuranceType: {
          type: [String],
          validate: {
            validator: async function (value) {
              if (!this.certificationType) return true;
              try {
                const certType = await mongoose
                  .model('CertificationType')
                  .findById(this.certificationType);
                if (!certType) return true;
                // Only require if insuranceType is a required field
                return !certType.requiredFields.includes('insuranceType') || (Array.isArray(value) && value.length > 0 && value.every(v => typeof v === 'string' && v.trim().length > 0));
              } catch (error) {
                console.error('Validation error for certification insuranceType:', error);
                return true;
              }
            },
            message: 'At least one insurance type is required for insurance certifications',
          },
        },
        documents: [
          {
            url: {
              type: String,
              required: [true, 'Document URL is required'],
            },
            publicId: {
              type: String,
              required: [true, 'Cloudinary public ID is required'],
            },
            fileName: {
              type: String,
              required: [true, 'File name is required'],
            },
            fileType: {
              type: String,
              required: [true, 'File type is required'],
              enum: ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'],
            },
            fileSize: {
              type: Number,
              validate: {
                validator: function (value) {
                  return !value || value <= 5242880; // 5MB limit
                },
                message: 'File size cannot exceed 5MB',
              },
            },
            uploadedAt: {
              type: Date,
              default: Date.now,
            },
            _id: false,
          },
        ],
        verificationStatus: {
          type: String,
          enum: ['Pending', 'Verified', 'Rejected', 'Expiring Soon', 'Expired'],
          default: 'Pending',
        },
        verifiedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
        verificationDate: Date,
        rejectionReason: String,
        /** Latest admin Document Intelligence review pointers (Phase 1 governance). */
        lastOcrReviewId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'DocumentIntelligenceReview',
        },
        lastOcrDocumentId: { type: String },
        lastOcrAt: { type: Date },
        documentKey: { type: String, index: true },
        verificationAxis: {
          type: String,
          enum: ['UPLOADED', 'PENDING_REVIEW', 'VERIFIED', 'REJECTED', 'REPLACEMENT_REQUIRED'],
        },
        expiryStatus: {
          type: String,
          enum: ['NO_EXPIRY', 'DATE_REQUIRED', 'VALID', 'EXPIRING_SOON', 'EXPIRING_URGENT', 'EXPIRED'],
        },
        expiryEvaluatedAt: { type: Date },
        daysRemaining: { type: Number },
        replacementFor: { type: String },
        supersededAt: { type: Date },
        supersededBy: { type: String },
      },
    ],

    // Health information section
    healthInformation: {
      hasWorkersCompensation: {
        type: Boolean,
        default: null, // Changed from false to null to distinguish between unset and false
      },
      workersCompensationDetails: {
        type: String,
        trim: true,
      },
      hasMedicalConditions: {
        type: Boolean,
        default: null,
      },
      medicalConditionsDescription: {
        type: String,
        trim: true,
      },
      conditionsAffectingWork: {
        type: String,
        trim: true,
      },
      covidVaccinated: {
        type: Boolean,
        default: null,
      },
      fluVaccinated: {
        type: Boolean,
        default: null,
      },
      otherVaccinations: [
        {
          name: { type: String, required: true },
          vaccinated: { type: Boolean, default: false },
          date: { type: Date },
        },
      ],
      hasHealthClearance: {
        type: Boolean,
        default: null,
      },
      healthClearanceDate: Date,
      healthClearanceNotes: String,
      canLiftPatients: {
        type: Boolean,
        default: null,
      },

      requiresSpecialAccommodation: {
        type: Boolean,
        default: null,
      },

    },

    workHistory: [
      {
        title: {
          type: String,
          required: [true, 'Job title is required'],
          trim: true,
        },
        company: {
          type: String,
          required: [true, 'Company name is required'],
          trim: true,
        },
        location: {
          type: String,
          trim: true,
        },
        startDate: {
          type: Date,
          required: [true, 'Start date is required'],
        },
        endDate: {
          type: Date,
          validate: {
            validator: function (value) {
              // Allow null/undefined endDate for current jobs
              if (!value) return this.current === true;
              if (!this.startDate) return true;
              return value >= this.startDate;
            },
            message: 'End date must be after start date',
          },
        },
        current: {
          type: Boolean,
          default: false,
        },
        description: {
          type: String,
          trim: true,
        },
      },
    ],
    CV: {
      url: {
        type: String,
        required: [true, 'CV URL is required'],
      },
      publicId: {
        type: String,
        required: [true, 'Cloudinary public ID is required'],
      },
      fileName: {
        type: String,
        required: [true, 'File name is required'],
      },
      fileType: {
        type: String,
        required: [true, 'File type is required'],
        enum: ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'],
      },
      fileSize: {
        type: Number,
        validate: {
          validator: function (value) {
            return !value || value <= 5242880; // 5MB limit
          },
          message: 'File size cannot exceed 5MB',
        },
      },
      uploadedAt: {
        type: Date,
        default: Date.now,
      },
    },

    references: [
      {
        name: {
          type: String,
          required: [true, 'Reference name is required'],
          trim: true,
        },
        company: {
          type: String,
          trim: true,
        },
        phone: {
          type: String,
          trim: true,
          required: [true, 'Reference phone is required'],
        },
        email: {
          type: String,
          lowercase: true,
          trim: true,
          required: [true, 'Reference email is required'],
          validate: [validator.isEmail, 'Please provide a valid email'],
        },
        position: {
          type: String,
          trim: true,
          required: [true, 'Reference position is required'],
        },
        verified: {
          type: Boolean,
          default: false,
        },
        // invited → pending → verified | declined
        status: {
          type: String,
          enum: ['invited', 'pending', 'verified', 'declined'],
          default: 'pending',
        },
        invitedAt: Date,
        verifiedAt: Date,
      },
    ],

    verificationStatus: {
      overall: {
        type: String,
        enum: ['Unverified', 'Partially Verified', 'Fully Verified'],
        default: 'Unverified',
      },
      identityVerified: {
        type: Boolean,
        default: false,
      },
      backgroundCheckPassed: {
        type: Boolean,
        default: false,
      },
      skillsVerified: {
        type: Boolean,
        default: false,
      },
    },

    profileCompleteness: {
      percentage: {
        type: Number,
        default: 0,
        min: 0,
        max: 100,
      },
      completedSections: {
        basicInfo: {
          type: Boolean,
          default: false,
        },
        
        workHistory: {
          type: Boolean,
          default: false,
        },
        references: {
          type: Boolean,
          default: false,
        },

        availability: {
          type: Boolean,
          default: false,
        },
        certifications: {
          type: Boolean,
          default: false,
        },
        healthInformation: {
          type: Boolean,
          default: false,
        }
      },
    },

    ratings: {
      average: {
        type: Number,
        default: 0,
        min: 0,
        max: 5,
      },
      count: {
        type: Number,
        default: 0,
        min: 0,
      },
    },

    lastActiveDate: {
      type: Date,
      default: Date.now,
    },

    onboardingComplete: {
      type: Boolean,
      default: false,
    },

    // Denormalized searchable blob for $text
    searchText: {
      type: String,
      default: '',
    },

    /**
     * Denormalized match signals — rebuilt on save from onboarding fields.
     * Consumed by client matching + job scoring (not ad-hoc User shapes).
     */
    matchIndex: {
      skillTags: [String],
      languages: [
        {
          language: String,
          proficiency: String,
          _id: false,
        },
      ],
      rateMin: Number,
      rateMax: Number,
      expectedHourlyRate: Number,
      suburb: String,
      kmWillingToTravel: Number,
      availableDays: [String],
      slotCount: { type: Number, default: 0 },
      yearsExperience: { type: Number, default: 0 },
      hasNdisScreening: { type: Boolean, default: false },
      hasPoliceCheck: { type: Boolean, default: false },
      hasWwcc: { type: Boolean, default: false },
      screeningExpiry: Date,
      policeCheckExpiry: Date,
      wwccExpiry: Date,
      canLiftPatients: { type: Boolean, default: null },
      covidVaccinated: { type: Boolean, default: null },
      fluVaccinated: { type: Boolean, default: null },
      referencesVerifiedCount: { type: Number, default: 0 },
      referencesSubmittedCount: { type: Number, default: 0 },
      matchabilityScore: { type: Number, default: 0, min: 0, max: 100 },
      updatedAt: Date,
    },

    /**
     * Cached eligibility snapshot (Phase 2). Recomputed on admin evaluate / apply.
     * Source of truth remains evaluateWorkerEligibility — this is display/query cache only.
     */
    eligibilitySummary: {
      eligible: { type: Boolean, default: null },
      blockerCodes: [String],
      warningCodes: [String],
      dimensions: { type: mongoose.Schema.Types.Mixed },
      evaluatedAt: Date,
      policyVersion: { type: String, default: 'v1-static' },
    },

    /**
     * Worker notification channel preferences (Phase 2).
     */
    notificationPreferences: {
      email: {
        jobAlerts: { type: Boolean, default: true },
        applicationUpdates: { type: Boolean, default: true },
        certificationExpiry: { type: Boolean, default: true },
        documentVerification: { type: Boolean, default: true },
        timesheetUpdates: { type: Boolean, default: true },
        progressNoteUpdates: { type: Boolean, default: true },
        matchingInvites: { type: Boolean, default: true },
        shiftOffers: { type: Boolean, default: true },
        rosterUpdates: { type: Boolean, default: true },
        marketing: { type: Boolean, default: false },
      },
      sms: {
        urgentAlerts: { type: Boolean, default: true },
        certificationExpiry: { type: Boolean, default: false },
      },
      inApp: {
        enabled: { type: Boolean, default: true },
      },
      quietHours: {
        enabled: { type: Boolean, default: false },
        start: { type: String, default: '21:00', trim: true },
        end: { type: String, default: '07:00', trim: true },
      },
      updatedAt: { type: Date, default: Date.now },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ═══════════════════════════════════════════════════════════════════════════════
// INDEXES - Optimized for performance
// ═══════════════════════════════════════════════════════════════════════════════

// Existing indexes
// Note: user field already has index from unique constraint, no need for duplicate
workerProfileSchema.index({ 'verificationStatus.overall': 1 });
workerProfileSchema.index({ 'profileCompleteness.percentage': 1 });
workerProfileSchema.index({ residencyStatus: 1 });
workerProfileSchema.index({ lastActiveDate: -1 });

// Text search index - MongoDB full-text search (Production-ready, scalable)
// This enables fast text search using $text operator with stemming support
workerProfileSchema.index(
  { 
    searchText: 'text' 
  },
  {
    name: 'worker_search_text_idx',
    weights: {
      searchText: 1
    },
    default_language: 'english'
    // NOTE: language_override removed for safety and consistency
    // English stemming works for 95%+ of use cases
    // Can be re-enabled with proper validation if multi-language support needed
  }
);

// Compound indexes for common filter combinations
workerProfileSchema.index({ 
  'availability.suburb': 1, 
  'verificationStatus.overall': 1,
  'ratings.average': -1 
});

workerProfileSchema.index({ 
  skillTags: 1, 
  'ratings.average': -1,
  'verificationStatus.overall': 1
});

workerProfileSchema.index({ 
  expectedHourlyRate: 1,
  'verificationStatus.overall': 1
});

// Virtual property for completed jobs count
workerProfileSchema.virtual('completedJobsCount', {
  ref: 'Job',
  localField: 'user',
  foreignField: 'worker',
  count: true,
  match: { status: 'completed' },
});

// ═══════════════════════════════════════════════════════════════════════════════
// SEARCH TEXT GENERATOR - Modular & Extensible
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Generate searchable text from worker profile
 * MODULAR DESIGN: Easy to add/remove fields in the future
 * 
 * @param {Object} profile - Worker profile document
 * @returns {String} - Concatenated searchable text
 */
function generateSearchText(profile) {
  const searchableFields = [];

  // ─────────────────────────────────────────────────────────────────────────────
  // CURRENT FIELDS (MVP)
  // ─────────────────────────────────────────────────────────────────────────────

  // 0. Worker Name (HIGHEST PRIORITY - clients search by name first!)
  if (profile.firstName || profile.lastName) {
    const fullName = `${profile.firstName || ''} ${profile.lastName || ''}`.trim();
    if (fullName) {
      searchableFields.push(fullName);
    }
  }

  // 1. Biography (most important)
  if (profile.biography) {
    // Strip HTML tags for clean search
    // NOTE: This regex is safe for stored/trusted HTML (from rich text editor)
    // Not suitable for arbitrary user input (XSS risk)
    const cleanBio = profile.biography
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '') // Remove scripts
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')   // Remove styles
      .replace(/<[^>]*>/g, ' ')                                           // Remove HTML tags
      .replace(/&nbsp;/gi, ' ')                                           // Replace &nbsp;
      .replace(/&[a-z]+;/gi, ' ')                                         // Replace HTML entities
      .replace(/\s+/g, ' ')                                               // Normalize whitespace
      .trim();
    searchableFields.push(cleanBio);
  }

  // 2. Skills (high importance)
  if (profile.skillTags && profile.skillTags.length > 0) {
    searchableFields.push(profile.skillTags.join(' '));
  }

  // 3. Languages
  if (profile.languages && profile.languages.length > 0) {
    const langs = profile.languages.map(l => `${l.language} ${l.proficiency}`).join(' ');
    searchableFields.push(langs);
  }

  // 4. Location
  if (profile.availability?.suburb) {
    searchableFields.push(profile.availability.suburb);
  }

  // 5. Work History (job titles, companies)
  if (profile.workHistory && profile.workHistory.length > 0) {
    const workText = profile.workHistory
      .map(w => `${w.jobTitle || ''} ${w.companyName || ''} ${w.responsibilities || ''}`)
      .join(' ');
    searchableFields.push(workText);
  }

  // 6. Certifications (titles)
  if (profile.certifications && profile.certifications.length > 0) {
    const certNames = profile.certifications
      .map(c => c.name || '')
      .filter(Boolean)
      .join(' ');
    if (certNames) searchableFields.push(certNames);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // FUTURE FIELDS (Easy to add later)
  // ─────────────────────────────────────────────────────────────────────────────
  
  // Uncomment/add when these fields exist:
  
  // if (profile.specializations) {
  //   searchableFields.push(profile.specializations.join(' '));
  // }
  
  // if (profile.educationHistory) {
  //   const eduText = profile.educationHistory.map(e => 
  //     `${e.institution} ${e.degree} ${e.fieldOfStudy}`
  //   ).join(' ');
  //   searchableFields.push(eduText);
  // }
  
  // if (profile.awards) {
  //   searchableFields.push(profile.awards.join(' '));
  // }

  // if (profile.interests) {
  //   searchableFields.push(profile.interests.join(' '));
  // }

  // ─────────────────────────────────────────────────────────────────────────────
  // NORMALIZE & RETURN
  // ─────────────────────────────────────────────────────────────────────────────

  // Join all fields, normalize whitespace
  // NOTE: No toLowerCase() needed - MongoDB text search is case-insensitive by default
  return searchableFields
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Helper function to check if health information is meaningfully completed
function isHealthInformationComplete(healthInfo) {
  if (!healthInfo) return false;

  // Check that all required boolean fields are explicitly set (not null/undefined)
  const requiredBooleanFields = [
    'hasWorkersCompensation',
    'hasMedicalConditions',
    'covidVaccinated',
    'fluVaccinated',
    'hasHealthClearance',
    'canLiftPatients',

    'requiresSpecialAccommodation',

  ];

  for (const field of requiredBooleanFields) {
    if (healthInfo[field] === null || healthInfo[field] === undefined) {
      return false;
    }
  }

  // Conditional validation - if true, then description/details are required
  if (
    healthInfo.hasMedicalConditions === true &&
    (!healthInfo.medicalConditionsDescription ||
      healthInfo.medicalConditionsDescription.trim() === '')
  ) {
    return false;
  }

  if (
    healthInfo.hasWorkersCompensation === true &&
    (!healthInfo.workersCompensationDetails ||
      healthInfo.workersCompensationDetails.trim() === '')
  ) {
    return false;
  }

  if (
    healthInfo.requiresSpecialAccommodation === true &&
    (!healthInfo.conditionsAffectingWork ||
      healthInfo.conditionsAffectingWork.trim() === '')
  ) {
    return false;
  }



  if (
    healthInfo.hasHealthClearance === true &&
    !healthInfo.healthClearanceDate
  ) {
    return false;
  }

  return true;
}

const COMPLETENESS_SECTION_COUNT = 6;
const {
  hasMandatoryCertifications,
  hasOverlappingSlots,
  buildMatchIndex,
} = require('../services/worker-profile/matchIndexService');

// Helper function to calculate profile completeness.
// Six equal sections: profile, work history, references, availability, certifications, health.
// Pass options.certificationsComplete when already resolved (async mandatory check).
function calculateProfileCompleteness(profile, options = {}) {
  const completedSections = {
    basicInfo: false,
    workHistory: false,
    references: false,
    availability: false,
    certifications: false,
    healthInformation: false,
  };

  const hasCV = profile.CV && (
    (typeof profile.CV === 'object' && profile.CV.url && profile.CV.publicId) ||
    (typeof profile.CV === 'string' && profile.CV.trim().length > 0)
  );

  if (
    profile.expectedHourlyRate !== null &&
    profile.expectedHourlyRate !== undefined &&
    profile.expectedHourlyRate >= 20 &&
    profile.expectedHourlyRate <= 100 &&
    profile.languages &&
    profile.languages.length > 0 &&
    hasCV
  ) {
    completedSections.basicInfo = true;
  }

  const slots = profile.availability?.customTimeSlots || [];
  if (
    profile.availability &&
    slots.length > 0 &&
    profile.availability.suburb &&
    profile.availability.kmWillingToTravel >= 1 &&
    !hasOverlappingSlots(slots)
  ) {
    completedSections.availability = true;
  }

  if (typeof options.certificationsComplete === 'boolean') {
    completedSections.certifications = options.certificationsComplete;
  } else if (profile.certifications && profile.certifications.length > 0 && profile.residencyStatus) {
    // Sync fallback — prefer async calculateProfileCompletenessAsync on save paths
    completedSections.certifications = profile.certifications.length > 0 && !!profile.residencyStatus;
  }

  if (isHealthInformationComplete(profile.healthInformation)) {
    completedSections.healthInformation = true;
  }

  if (profile.workHistory && profile.workHistory.length > 0) {
    completedSections.workHistory = true;
  }

  if (profile.references && profile.references.length === 2) {
    completedSections.references = true;
  }

  const completedCount = Object.values(completedSections).filter(Boolean).length;
  const percentage = Math.round((completedCount / COMPLETENESS_SECTION_COUNT) * 100);

  return { percentage, completedSections };
}

async function calculateProfileCompletenessAsync(profile) {
  const certificationsComplete = await hasMandatoryCertifications(profile);
  return calculateProfileCompleteness(profile, { certificationsComplete });
}

// ═══════════════════════════════════════════════════════════════════════════════
// PRE-SAVE HOOK 1: Sync name from User model (for search optimization)
// ═══════════════════════════════════════════════════════════════════════════════
// This MUST run BEFORE searchText generation to ensure names are included
workerProfileSchema.pre('save', async function (next) {
  try {
    // Only sync if:
    // 1. This is a new document (no firstName/lastName yet)
    // 2. User reference changed (edge case)
    const needsSync = this.isNew || 
                      this.isModified('user') || 
                      !this.firstName || 
                      !this.lastName;
    
    if (needsSync && this.user) {
      // Populate user to get name
      const User = mongoose.model('User');
      const user = await User.findById(this.user).select('firstName lastName').lean();
      
      if (user) {
        this.firstName = user.firstName;
        this.lastName = user.lastName;
      }
    }
    
    next();
  } catch (error) {
    next(error);
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// PRE-SAVE HOOK 2: Auto-generate searchText for optimized full-text search
// ═══════════════════════════════════════════════════════════════════════════════
workerProfileSchema.pre('save', function (next) {
  // ─────────────────────────────────────────────────────────────────────────────
  // PERFORMANCE OPTIMIZATION: Only regenerate if searchable fields changed
  // ─────────────────────────────────────────────────────────────────────────────
  // This prevents unnecessary CPU cycles and index churn on unrelated updates
  // (e.g., lastActiveDate, ratings, verification status changes)
  
  const searchableFields = [
    'firstName',        // Worker name (highest priority for search)
    'lastName',         // Worker name
    'biography',
    'skillTags',
    'languages',
    'availability.suburb',
    'workHistory',
    'certifications'
  ];
  
  // Check if any searchable field was modified
  const needsRegeneration = searchableFields.some(field => this.isModified(field));
  
  // Also regenerate if searchText doesn't exist (new document)
  if (needsRegeneration || !this.searchText) {
    this.searchText = generateSearchText(this);
  }
  
  next();
});

// Pre-save: completeness + match index (async mandatory cert check)
workerProfileSchema.pre('save', async function (next) {
  try {
    if (this.availability?.customTimeSlots?.length && hasOverlappingSlots(this.availability.customTimeSlots)) {
      return next(new Error('Availability time slots cannot overlap on the same day'));
    }

    const { percentage, completedSections } = await calculateProfileCompletenessAsync(this);
    this.profileCompleteness.percentage = percentage;
    this.profileCompleteness.completedSections = completedSections;
    this.lastActiveDate = new Date();

    this.matchIndex = await buildMatchIndex(this);
    this.markModified('matchIndex');

    next();
  } catch (err) {
    next(err);
  }
});

// Pre-save middleware for work history validation
workerProfileSchema.pre('save', function (next) {
  // Only enforce work history requirement if workHistory is being set/modified
  if (this.isModified('workHistory')) {
    if (!this.workHistory || this.workHistory.length === 0) {
      return next(new Error('At least one work experience is required'));
    }
    for (const job of this.workHistory) {
      // If current job, endDate should not be set or should be null
      if (job.current && job.endDate) {
        job.endDate = null;
      }
      // If not current job and no end date, set current to false
      if (!job.current && !job.endDate && job.startDate) {
        return next(
          new Error('End date is required for non-current positions')
        );
      }
    }
  }
  next();
});

// Health Information validation using pre-save middleware
workerProfileSchema.pre('save', function (next) {
  const healthInfo = this.healthInformation;

  if (!healthInfo) return next();

  // Only validate if health information section is being completed
  const hasAnyHealthInfo = Object.values(healthInfo).some(
    (value) => value !== null && value !== undefined && value !== ''
  );

  if (!hasAnyHealthInfo) return next();

  // Conditional validation only if the dependent field is true
  if (
    healthInfo.hasMedicalConditions === true &&
    (!healthInfo.medicalConditionsDescription ||
      healthInfo.medicalConditionsDescription.trim() === '')
  ) {
    return next(
      new Error(
        'Medical conditions description is required when medical conditions are indicated'
      )
    );
  }

  if (
    healthInfo.hasWorkersCompensation === true &&
    (!healthInfo.workersCompensationDetails ||
      healthInfo.workersCompensationDetails.trim() === '')
  ) {
    return next(
      new Error(
        'Workers compensation details are required when workers compensation is indicated'
      )
    );
  }

  if (
    healthInfo.requiresSpecialAccommodation === true &&
    (!healthInfo.conditionsAffectingWork ||
      healthInfo.conditionsAffectingWork.trim() === '')
  ) {
    return next(
      new Error(
        'Description of conditions affecting work is required when special accommodation is needed'
      )
    );
  }



  if (
    healthInfo.hasHealthClearance === true &&
    !healthInfo.healthClearanceDate
  ) {
    return next(
      new Error(
        'Health clearance date is required when health clearance is indicated'
      )
    );
  }

  next();
});

// Pre-save middleware for certification validation based on residency status
workerProfileSchema.pre('save', async function (next) {
  if (
    !this.isModified('certifications') &&
    !this.isModified('residencyStatus')
  ) {
    return next();
  }

  if (!this.certifications || this.certifications.length === 0) {
    return next();
  }

  try {
    const CertificationType = mongoose.model('CertificationType');

    // Get all certification types in one query
    const certTypeIds = this.certifications
      .map((c) => c.certificationType)
      .filter((id) => id); // Filter out null/undefined IDs

    if (certTypeIds.length === 0) return next();

    const certTypes = await CertificationType.find({
      _id: { $in: certTypeIds },
    });

    const certTypeMap = new Map(certTypes.map((ct) => [ct._id.toString(), ct]));

    // Check residency status groups
    const isPermanentResident = [
      'Citizen',
      'NZCitizen',
      'PermanentResident',
    ].includes(this.residencyStatus);
    const isTemporaryResident = [
      'TemporaryVisa',
      'StudentVisa',
      'WorkingHoliday',
      'TemporaryGraduateVisa',
      'TSS',
      'BridgingVisa',
      'OtherTemporaryVisa',
    ].includes(this.residencyStatus);
    const isOther = this.residencyStatus === 'Other';

    // Validate each certification
    for (const cert of this.certifications) {
      if (!cert.certificationType) continue;

      const certType = certTypeMap.get(cert.certificationType.toString());
      if (!certType) {
        return next(
          new Error(`Invalid certification type: ${cert.certificationType}`)
        );
      }

      // Validate required fields
      if (certType.requiredFields) {
        for (const field of certType.requiredFields) {
          if (!cert[field]) {
            return next(
              new Error(
                `Missing required field '${field}' for ${certType.name}`
              )
            );
          }
        }
      }

      // Visa-related certifications validation
      if (certType.isVisa) {
        if (isPermanentResident) {
          return next(
            new Error(
              `Permanent residents cannot have visa certifications like ${certType.name}`
            )
          );
        }

        if (
          certType.visaSettings &&
          certType.visaSettings.allowedResidencyStatuses &&
          !certType.visaSettings.allowedResidencyStatuses.includes(
            this.residencyStatus
          )
        ) {
          return next(
            new Error(
              `Visa ${certType.name} is not valid for your residency status`
            )
          );
        }
      }

      // Citizenship/PR proof validation
      if (certType.isResidencyProof && !isPermanentResident) {
        return next(
          new Error(
            `Only citizens or permanent residents can provide ${certType.name}`
          )
        );
      }
    }

    // Check mandatory certifications based on residency status
    if (this.residencyStatus) {
      let mandatoryQuery = { isMandatory: true };

      if (isPermanentResident) {
        mandatoryQuery = {
          $or: [{ isMandatory: true }, { isResidencyProof: true }],
        };
      } else if (isTemporaryResident) {
        mandatoryQuery = {
          $or: [
            { isMandatory: true },
            { isRequiredForTemporaryResidents: true },
          ],
        };
      } else if (isOther) {
        mandatoryQuery = {
          $or: [
            { isMandatory: true },
            { isRequiredForOtherResidencyStatus: true },
          ],
        };
      }

      const mandatoryTypes = await CertificationType.find(mandatoryQuery);

      for (const mandatoryType of mandatoryTypes) {
        const hasCert = this.certifications.some(
          (cert) =>
            cert.certificationType &&
            cert.certificationType.equals(mandatoryType._id)
        );

        if (!hasCert) {
          return next(
            new Error(`Missing mandatory certification: ${mandatoryType.name}`)
          );
        }
      }
    }

    next();
  } catch (error) {
    next(error);
  }
});

// Add pre-save middleware to prevent duplicate otherCertifications titles
workerProfileSchema.pre('save', function (next) {
  // Only run if otherCertifications is being modified
  if (this.isModified('otherCertifications') && Array.isArray(this.otherCertifications) && this.otherCertifications.length > 0) {
    const seen = new Set();
    for (const cert of this.otherCertifications) {
      const title = cert.certificationTitle && cert.certificationTitle.trim().toLowerCase();
      if (!title) continue; // Ignore empty or missing titles
      if (seen.has(title)) {
        return next(new Error('Duplicate other certification title: ' + cert.certificationTitle));
      }
      seen.add(title);
    }
  }
  next();
});

// Pre-update middleware for handling document cleanup
workerProfileSchema.pre('findOneAndUpdate', async function (next) {
  try {
    const docToUpdate = await this.model.findOne(this.getQuery());
    if (!docToUpdate) return next();

    const update = this.getUpdate();

    // Check if certifications are being updated
    if (update.$set && update.$set.certifications) {
      // Find certifications that are being removed
      const oldCerts = docToUpdate.certifications || [];
      const newCerts = update.$set.certifications || [];

      // Compare and find removed documents
      const removedDocs = [];
      oldCerts.forEach((oldCert) => {
        const stillExists = newCerts.some(
          (newCert) =>
            newCert.number === oldCert.number &&
            newCert.certificationType &&
            oldCert.certificationType &&
            newCert.certificationType.toString() ===
              oldCert.certificationType.toString()
        );
        if (!stillExists && oldCert.documents) {
          removedDocs.push(...oldCert.documents);
        }
      });

      // Delete from Cloudinary if function exists
      if (
        removedDocs.length > 0 &&
        typeof deleteCloudinaryAssets === 'function'
      ) {
        await deleteCloudinaryAssets(removedDocs.map((doc) => doc.publicId));
      }
    }

    // Calculate profile completeness + match index for updates
    if (update.$set) {
      const updatedProfile = { ...docToUpdate.toObject(), ...update.$set };
      const { percentage, completedSections } =
        await calculateProfileCompletenessAsync(updatedProfile);

      update.$set['profileCompleteness.percentage'] = percentage;
      update.$set['profileCompleteness.completedSections'] = completedSections;
      update.$set.lastActiveDate = new Date();
      update.$set.matchIndex = await buildMatchIndex(updatedProfile);
    }

    next();
  } catch (error) {
    next(error);
  }
});

// Instance method to recalculate profile completeness
workerProfileSchema.methods.recalculateCompleteness = async function () {
  const { percentage, completedSections } = await calculateProfileCompletenessAsync(this);
  this.profileCompleteness.percentage = percentage;
  this.profileCompleteness.completedSections = completedSections;
  this.matchIndex = await buildMatchIndex(this);
  return this;
};

// Static method to find profiles by completion percentage
workerProfileSchema.statics.findByCompleteness = function (minPercentage = 0) {
  return this.find({
    'profileCompleteness.percentage': { $gte: minPercentage },
  });
};

// Static method to get completion stats
workerProfileSchema.statics.getCompletionStats = function () {
  return this.aggregate([
    {
      $group: {
        _id: null,
        avgCompletion: { $avg: '$profileCompleteness.percentage' },
        totalProfiles: { $sum: 1 },
        fullyCompleted: {
          $sum: {
            $cond: [{ $eq: ['$profileCompleteness.percentage', 100] }, 1, 0],
          },
        },
        partiallyCompleted: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $gt: ['$profileCompleteness.percentage', 0] },
                  { $lt: ['$profileCompleteness.percentage', 100] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);
};

workerProfileSchema.statics.calculateProfileCompleteness = function calculate(profile) {
  return calculateProfileCompleteness(profile);
};

workerProfileSchema.pre('validate', function unsetIncompleteAvailabilityPoint(next) {
  const loc = this.availability?.location;
  if (!loc) return next();
  const coords = loc.coordinates;
  if (!Array.isArray(coords) || coords.length !== 2) {
    this.availability.location = undefined;
    this.markModified('availability');
  }
  return next();
});

workerProfileSchema.statics.calculateProfileCompletenessAsync = function calculateAsync(profile) {
  return calculateProfileCompletenessAsync(profile);
};

workerProfileSchema.statics.generateSearchText = function searchText(profile) {
  return generateSearchText(profile);
};

workerProfileSchema.index({ 'matchIndex.hasNdisScreening': 1 });
workerProfileSchema.index({ 'matchIndex.suburb': 1, 'matchIndex.expectedHourlyRate': 1 });
workerProfileSchema.index({ 'matchIndex.matchabilityScore': -1 });
workerProfileSchema.index({ 'matchIndex.availableDays': 1, 'matchIndex.slotCount': -1 });
workerProfileSchema.index({ 'availability.location': '2dsphere' }, { sparse: true });
workerProfileSchema.index({ 'eligibilitySummary.eligible': 1, 'eligibilitySummary.evaluatedAt': -1 });
workerProfileSchema.index({ 'certifications.verificationStatus': 1 });
workerProfileSchema.index({ 'otherCertifications.verificationStatus': 1 });

module.exports = mongoose.model('WorkerProfile', workerProfileSchema);
