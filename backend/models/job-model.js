/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * JOB MODEL — Support Worker Talent Pool Platform
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Production-ready job posting model for talent pool/marketplace platform:
 * - Individual clients: Can use profile preferences as defaults when posting
 * - Organizations: Must specify unique requirements per job (each job for different clients)
 * - Single source of truth for worker matching and job requirements
 * 
 * BUSINESS MODEL:
 * - Clients post jobs with detailed requirements
 * - Platform matches workers based on job criteria
 * - All job-specific preferences/requirements stored here (not in client profile)
 * 
 * @module models/job-model
 */

const mongoose = require('mongoose');

// Import enums from client profile model for consistency
const {
  SUPPORT_CATEGORIES,
  PREFERRED_WORKER_GENDER,
  DAYS,
  TIME_SLOTS,
  DIETARY_RESTRICTIONS
} = require('./client-profile-model');

const jobSchema = new mongoose.Schema({
  // ═══════════════════════════════════════════════════════════════════
  // BASIC JOB INFORMATION
  // ═══════════════════════════════════════════════════════════════════
  
  title: {
    type: String,
    required: [true, 'Job title is required'],
    trim: true,
    maxlength: [100, 'Job title must be less than 100 characters']
  },
  
  // Slug for clean URLs (e.g., /jobs/support-worker-needed-abc123)
  slug: {
    type: String,
    unique: true,
    trim: true,
    sparse: true // Allows null values but enforces uniqueness when present
  },
  
  description: {
    type: String,
    required: [true, 'Job description is required'],
    trim: true
  },
  
  employer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Job must belong to an employer'],
    index: true
  },
  
  clientProfile: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ClientProfile',
    required: [true, 'Client profile is required'],
    index: true
  },
  
  // ═══════════════════════════════════════════════════════════════════
  // JOB TYPE & SCHEDULE
  // ═══════════════════════════════════════════════════════════════════
  
  jobType: {
    type: String,
    enum: ['full-time', 'part-time', 'casual', 'contract', 'one-time'],
    required: [true, 'Job type is required']
  },
  
  category: {
    type: String,
    required: [true, 'Job category is required'],
    trim: true
  },
  
  startDate: {
    type: Date,
    required: [true, 'Start date is required']
  },
  
  endDate: {
    type: Date,
    validate: {
      validator: function(v) {
        return !v || v >= this.startDate;
      },
      message: 'End date must be after start date'
    }
  },
  
  // Weekly schedule (recurring pattern)
  schedule: [{
    day: {
      type: String,
      enum: DAYS,
      required: true
    },
    startTime: { type: String, required: true }, // e.g., "09:00"
    endTime: { type: String, required: true },   // e.g., "17:00"
    _id: false
  }],
  
  // Recurrence metadata for recurring jobs
  recurrence: {
    frequency: {
      type: String,
      enum: ['daily', 'weekly', 'monthly', 'none'],
      default: 'none'
    },
    until: {
      type: Date,
      validate: {
        validator: function(v) {
          return !v || v >= this.startDate;
        },
        message: 'Recurrence end date must be after start date'
      }
    },
    repeatCount: {
      type: Number,
      min: 0
    } // Number of times to repeat (0 = infinite)
  },
  
  // ═══════════════════════════════════════════════════════════════════
  // LOCATION
  // ═══════════════════════════════════════════════════════════════════
  
  location: {
    street: { type: String, trim: true },
    suburb: {
      type: String,
      required: [true, 'Suburb is required'],
      trim: true
    },
    state: {
      type: String,
      required: [true, 'State is required'],
      trim: true
    },
    postcode: { type: String, trim: true },
    
    // GeoJSON for location-based queries
    coordinates: {
      type: [Number], // [longitude, latitude]
      validate: {
        validator: function(v) {
          if (!v || v.length === 0) return true; // Optional
          if (v.length !== 2) return false;
          // Validate longitude: -180 to 180
          if (v[0] < -180 || v[0] > 180) return false;
          // Validate latitude: -90 to 90
          if (v[1] < -90 || v[1] > 90) return false;
          return v.every(num => typeof num === 'number' && !isNaN(num));
        },
        message: 'Coordinates must be [longitude, latitude] with valid ranges (-180 to 180 for longitude, -90 to 90 for latitude)'
      }
    }
  },
  
  // ═══════════════════════════════════════════════════════════════════
  // COMPENSATION
  // ═══════════════════════════════════════════════════════════════════
  
  hourlyRate: {
    min: {
      type: Number,
      required: [true, 'Minimum hourly rate is required'],
      min: [20, 'Minimum hourly rate must be at least $20/hour']
    },
    max: {
      type: Number,
      required: [true, 'Maximum hourly rate is required'],
      validate: {
        validator: function(v) {
          return v >= (this.hourlyRate?.min || 0);
        },
        message: 'Maximum rate must be greater than or equal to minimum rate'
      }
    }
  },
  
  // Rate type for flexibility
  rateType: {
    type: String,
    enum: ['hourly', 'daily', 'session', 'negotiable'],
    default: 'hourly'
  },
  
  // ═══════════════════════════════════════════════════════════════════
  // SUPPORT DETAILS (NDIS Categories, Service Areas)
  // ═══════════════════════════════════════════════════════════════════
  
  supportDetails: {
    // NDIS support categories required for this job
    categories: [{
      type: String,
      enum: SUPPORT_CATEGORIES,
      required: true
    }],
    
    // Service regions/areas where support is needed
    serviceRegions: [{
      type: String,
      trim: true,
      required: true
    }],
    
    // Support level/intensity for better matching complexity
    supportLevel: {
      type: String,
      enum: ['low', 'medium', 'high', 'intensive'],
      default: 'medium'
    },
    
    // Special requirements or notes
    specialRequirements: {
      type: String,
      trim: true
    },
    
    // NDIS-specific information (if applicable)
    ndis: {
      registered: { type: Boolean, default: false },
      planNumber: { type: String, trim: true }
    }
  },
  
  // ═══════════════════════════════════════════════════════════════════
  // WORKER CRITERIA (Requirements & Preferences for Matching)
  // ═══════════════════════════════════════════════════════════════════
  
  workerCriteria: {
    // ─── REQUIRED (Hard Requirements) ───────────────────────────
    required: {
      // Skills that worker MUST have
      skills: [{
        type: String,
        trim: true,
    required: true
      }],
      
      // Certifications/licenses required
      certifications: [{
        type: String,
        trim: true
      }],
      
      // Minimum experience level
      experienceLevel: {
        type: String,
        enum: ['entry', 'intermediate', 'experienced', 'expert', 'any'],
        default: 'any'
      },
      
      // Minimum years of experience
      minYearsExperience: {
        type: Number,
        min: 0,
        default: 0
      },
      
      // Language requirements
      languages: [{
        language: { type: String, trim: true, required: true },
        proficiency: {
          type: String,
          enum: ['basic', 'conversational', 'fluent', 'native'],
          default: 'conversational'
        },
        _id: false
      }],
      
      // Physical requirements
      physical: {
        ableToLift: { type: Boolean, default: false },
        liftingWeight: { type: Number }, // in kg
        ableToStand: { type: Boolean, default: false },
        ableToDrive: { type: Boolean, default: false },
        driversLicenseRequired: { type: Boolean, default: false }, // Driver's license requirement
        hasOwnVehicle: { type: Boolean, default: false },
        requiresOwnVehicle: { type: Boolean, default: false }, // Quick filter flag
        notes: { type: String, trim: true }
      },
      
      // Background check requirements
      backgroundCheck: {
        required: { type: Boolean, default: true },
        type: {
          type: String,
          enum: ['police_check', 'working_with_children', 'ndis_screening', 'all', 'none'],
          default: 'police_check'
        }
      },
      
      // Other must-have requirements
      other: {
        type: String,
        trim: true
      }
    },
    
    // ─── PREFERRED (Nice to Have) ───────────────────────────────
    preferred: {
      // Preferred worker gender
      gender: {
        type: String,
        enum: PREFERRED_WORKER_GENDER,
        default: 'any'
      },
      
      // Preferred age group
      ageGroup: {
        type: String,
        enum: ['any', '18-25', '26-40', '41-60', '60+'],
        default: 'any'
      },
      
      // Preferred personality traits
      personality: [{
        type: String,
        trim: true
      }], // e.g., "patient", "energetic", "calm", "friendly"
      
      // Preferred education level
      education: [{
        type: String,
        trim: true
      }], // e.g., "certificate_iii", "diploma", "degree"
      
      // Preferred experience areas (specific areas of expertise)
      experienceAreas: [{
        type: String,
        trim: true
      }],
      
      // Additional notes
      notes: {
        type: String,
        trim: true
      }
    }
  },
  
  // ═══════════════════════════════════════════════════════════════════
  // CULTURAL CONSIDERATIONS
  // ═══════════════════════════════════════════════════════════════════
  
  culturalConsiderations: {
    // Dietary requirements
    dietary: {
      restrictions: [{
        type: String,
        enum: DIETARY_RESTRICTIONS
      }],
      allergyDetails: { type: String, trim: true },
      notes: { type: String, trim: true }
    },
    
    // Religious considerations
    religious: {
      // Array of faiths; setter accepts legacy comma-separated string
      faith: {
        type: [{ type: String, trim: true }],
        set(value) {
          if (value == null || value === '') return [];
          if (Array.isArray(value)) {
            return value
              .flatMap((item) => String(item).split(','))
              .map((item) => item.trim())
              .filter(Boolean);
          }
          return String(value)
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean);
        },
      },
      observances: [{ type: String, trim: true }],
      genderSensitivity: { type: Boolean, default: false },
      notes: { type: String, trim: true }
    },
    
    // Lifestyle preferences
    lifestyle: {
      habits: [{ type: String, trim: true }],
      interests: [{ type: String, trim: true }],
      values: [{ type: String, trim: true }],
      notes: { type: String, trim: true }
    },
    
    // Communication style for personality matching
    communicationStyle: {
      type: String,
      enum: ['direct', 'gentle', 'structured', 'flexible', 'patient', 'energetic'],
      trim: true
    }
  },
  
  // ═══════════════════════════════════════════════════════════════════
  // SERVICE DELIVERY
  // ═══════════════════════════════════════════════════════════════════
  
  serviceDelivery: {
    inPerson: { type: Boolean, default: true },
    remote: { type: Boolean, default: false },
    locationType: {
      type: String,
      enum: ['client_home', 'community', 'center', 'school', 'hospital', 'other'],
      default: 'client_home'
    },
    sessionDurationMins: {
      type: Number,
      default: 60,
      min: [15, 'Session duration must be at least 15 minutes']
    },
    notes: { type: String, trim: true }
  },
  
  // ═══════════════════════════════════════════════════════════════════
  // AVAILABILITY PREFERENCES
  // ═══════════════════════════════════════════════════════════════════
  
  availability: [{
    day: {
      type: String,
      enum: DAYS,
      required: true
    },
    timeSlots: [{
      type: String,
      enum: TIME_SLOTS,
      required: true
    }],
    // Custom time range (if specific times needed beyond timeSlots)
    customTimes: [{
      startTime: { type: String, required: true }, // e.g., "14:30"
      endTime: { type: String, required: true },   // e.g., "16:45"
      _id: false
    }],
    _id: false
  }],
  
  // ═══════════════════════════════════════════════════════════════════
  // JOB STATUS & WORKFLOW
  // ═══════════════════════════════════════════════════════════════════
  
  status: {
    type: String,
    enum: ['draft', 'open', 'in-progress', 'filled', 'cancelled', 'expired'],
    default: 'draft'
  },
  
  // Track status changes for analytics
  lastStatusChangeAt: {
    type: Date
  },
  
  // Track job lineage (if reposted)
  repostedFrom: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Job'
  },
  
  // Selected worker (when job is filled)
  selectedWorker: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User' // Changed from 'Worker' to 'User' for consistency
  },
  
  // Job applicants
  applicants: [{
    worker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User', // Changed from 'Worker' to 'User' for consistency
      required: true
    },
    appliedAt: {
      type: Date,
      default: Date.now
    },
    status: {
      type: String,
      enum: ['pending', 'shortlisted', 'rejected', 'hired'],
      default: 'pending'
    },
    notes: { 
      type: String, 
      trim: true,
      maxlength: [500, 'Notes must be less than 500 characters']
    },
    // Match score/fit at time of application (for AI scoring)
    matchScore: {
      type: Number,
      min: 0,
      max: 100
    },
    // Match factors breakdown (for analytics)
    matchFactors: {
      skillsMatch: { type: Number, min: 0, max: 100 },
      experienceMatch: { type: Number, min: 0, max: 100 },
      locationMatch: { type: Number, min: 0, max: 100 },
      culturalFit: { type: Number, min: 0, max: 100 }
    },
    _id: false
  }],
  
  // ═══════════════════════════════════════════════════════════════════
  // METADATA
  // ═══════════════════════════════════════════════════════════════════
  
  viewCount: {
    type: Number,
    default: 0
  },
  
  // Flag: Were fields pre-filled from client profile?
  preFilledFromProfile: {
    type: Boolean,
    default: false
  },
  
  // Expiry date (auto-calculated or manual)
  expiresAt: {
    type: Date
  },

  /**
   * Frozen compliance snapshot at hire/fill (Phase 3).
   * Source was evaluateWorkerEligibility at capture time — do not re-compute for audit.
   */
  complianceSnapshot: {
    capturedAt: Date,
    policyVersion: { type: String, default: 'v1-static' },
    eligible: Boolean,
    blockers: [{ code: String, requirement: String, reason: String, _id: false }],
    warnings: [{ code: String, requirement: String, reason: String, _id: false }],
    dimensions: { type: mongoose.Schema.Types.Mixed },
    matchIndex: {
      hasNdisScreening: Boolean,
      hasPoliceCheck: Boolean,
      hasWwcc: Boolean,
      screeningExpiry: Date,
      policeCheckExpiry: Date,
      matchabilityScore: Number,
      slotCount: Number,
    },
    verificationOverall: String,
    workerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    workerProfileId: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkerProfile' },
    jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
    triggeredBy: {
      type: String,
      enum: ['hire', 'fill', 'admin'],
    },
  },
  
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// ═══════════════════════════════════════════════════════════════════
// INDEXES
// ═══════════════════════════════════════════════════════════════════

// Core indexes
jobSchema.index({ status: 1, createdAt: -1 });
jobSchema.index({ status: 1, updatedAt: -1 });
jobSchema.index({ status: 1, 'complianceSnapshot.eligible': 1 });
jobSchema.index({ employer: 1, status: 1 });
jobSchema.index({ clientProfile: 1 });
jobSchema.index({ expiresAt: 1 });

// Geospatial index for location-based queries
jobSchema.index({ 'location.coordinates': '2dsphere' });

// Text search index
jobSchema.index({ title: 'text', description: 'text' });

// Matching indexes
jobSchema.index({ 'supportDetails.categories': 1 });
jobSchema.index({ 'supportDetails.serviceRegions': 1 });
jobSchema.index({ 'workerCriteria.required.skills': 1 });
jobSchema.index({ 'workerCriteria.required.experienceLevel': 1 });
jobSchema.index({ 'workerCriteria.required.backgroundCheck.required': 1 });
jobSchema.index({ 'workerCriteria.preferred.gender': 1 });

// Compound indexes for dashboard queries
jobSchema.index({ status: 1, jobType: 1, createdAt: -1 });
jobSchema.index({ employer: 1, createdAt: -1 });

// Additional compound indexes for filtered searches
jobSchema.index({ 'workerCriteria.required.skills': 1, 'location.state': 1 });
jobSchema.index({ 'supportDetails.categories': 1, 'location.state': 1 });
jobSchema.index({ status: 1, expiresAt: 1 }); // For finding expiring jobs
jobSchema.index({ slug: 1 }); // For slug-based lookups
jobSchema.index({ repostedFrom: 1 }); // For tracking job lineage

// ═══════════════════════════════════════════════════════════════════
// VIRTUALS
// ═══════════════════════════════════════════════════════════════════

/**
 * Check if job has minimum required information for posting
 */
jobSchema.virtual('isReadyToPost').get(function() {
  return Boolean(
    this.title &&
    this.description &&
    this.supportDetails?.categories?.length > 0 &&
    this.supportDetails?.serviceRegions?.length > 0 &&
    this.workerCriteria?.required?.skills?.length > 0 &&
    this.location?.suburb &&
    this.location?.state &&
    this.startDate &&
    this.hourlyRate?.min &&
    this.hourlyRate?.max
  );
});

/**
 * Check if job is active (open for applications)
 */
jobSchema.virtual('isActive').get(function() {
  return this.status === 'open' && 
         (!this.expiresAt || this.expiresAt > new Date());
});

/**
 * Get number of pending applicants
 */
jobSchema.virtual('pendingApplicantsCount').get(function() {
  return this.applicants?.filter(a => a.status === 'pending').length || 0;
});

/**
 * Get days until job expires
 * Returns null if no expiry date set
 */
jobSchema.virtual('daysUntilExpiry').get(function() {
  if (!this.expiresAt) return null;
  const now = new Date();
  const diff = this.expiresAt - now;
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
});

/**
 * Get full formatted address
 * Combines street, suburb, state into readable string
 */
jobSchema.virtual('fullAddress').get(function() {
  if (!this.location) return null;
  const parts = [];
  if (this.location.street) parts.push(this.location.street);
  if (this.location.suburb) parts.push(this.location.suburb);
  if (this.location.state) parts.push(this.location.state);
  if (this.location.postcode) parts.push(this.location.postcode);
  return parts.join(', ') || null;
});

/**
 * Get matching factors for worker matching algorithm
 * Returns object with key factors for matching workers
 */
jobSchema.virtual('matchingFactors').get(function() {
  return {
    supportCategories: this.supportDetails?.categories || [],
    serviceRegions: this.supportDetails?.serviceRegions || [],
    requiredSkills: this.workerCriteria?.required?.skills || [],
    experienceLevel: this.workerCriteria?.required?.experienceLevel || 'any',
    preferredGender: this.workerCriteria?.preferred?.gender || 'any',
    backgroundCheckRequired: this.workerCriteria?.required?.backgroundCheck?.required || false
  };
});

/**
 * Check if job has complete worker criteria
 * Useful for validation and matching
 */
jobSchema.virtual('hasCompleteWorkerCriteria').get(function() {
  return Boolean(
    this.workerCriteria?.required?.skills?.length > 0
  );
});

// ═══════════════════════════════════════════════════════════════════
// STATIC METHODS
// ═══════════════════════════════════════════════════════════════════

/**
 * Create job with pre-filled data from client profile
 * 
 * IMPORTANT: Only works for INDIVIDUAL CLIENTS
 * Organizations must provide unique requirements per job (no defaults)
 * 
 * Uses the clientProfile.jobDefaultsFromPreferences virtual property
 * which returns null for organizations or if preferences not set
 * 
 * @param {Object} jobData - Job data from form submission
 * @param {Object} clientProfile - Client profile (must be populated)
 * @returns {Object} Job data with pre-filled fields
 */
jobSchema.statics.createWithProfileDefaults = function(jobData, clientProfile) {
  // Don't override if job already has data
  if (jobData.supportDetails?.categories?.length > 0) {
    return jobData;
  }
  
  // Use the virtual property from client profile
  // This automatically handles:
  // - Organizations: Returns null (no defaults)
  // - Individual clients without preferences: Returns null
  // - Individual clients with preferences: Returns formatted preferences
  const defaults = clientProfile?.jobDefaultsFromPreferences;
  
  if (defaults) {
    // Map profile preferences to job structure
    // The defaults object comes from clientProfile.jobDefaultsFromPreferences virtual
    jobData.supportDetails = {
      categories: defaults.supportCategories || [],
      serviceRegions: defaults.serviceRegions || [],
      specialRequirements: defaults.specialRequirements
    };
    
    jobData.workerCriteria = {
      preferred: {
        gender: defaults.workerPreferences?.preferredGender || 'any',
        ageGroup: defaults.workerPreferences?.preferredAgeGroup || 'any',
        experienceAreas: defaults.workerPreferences?.preferredExperienceAreas || []
      }
    };
    
    // Map cultural preferences structure
    if (defaults.culturalPreferences) {
      jobData.culturalConsiderations = {
        dietary: defaults.culturalPreferences.dietaryRequirements || {},
        religious: defaults.culturalPreferences.religiousConsiderations || {},
        lifestyle: defaults.culturalPreferences.lifestyleNotes || {}
      };
    }
    
    jobData.serviceDelivery = defaults.serviceDelivery || {
      inPerson: true,
      remote: false,
      sessionDurationMins: 60
    };
    
    jobData.availability = defaults.availability || [];
    
    jobData.preFilledFromProfile = true;
  }
  
  return jobData;
};

/**
 * Find matching workers for this job with intelligent scoring
 * 
 * Uses multi-factor scoring algorithm for better matching:
 * - Skills overlap (weight: 2x)
 * - Service regions match (weight: 1x)
 * - Experience level match (weight: 1.5x)
 * - Gender preference match (weight: 0.5x)
 * - Location proximity (weight: 1x if coordinates available)
 * 
 * @param {String} jobId - Job ID
 * @param {Object} options - Matching options
 * @param {Number} options.limit - Maximum results (default: 50)
 * @param {Boolean} options.includeScore - Include match score in results (default: true)
 * @returns {Promise<Array>} Array of matching workers with match scores, sorted by score
 */
jobSchema.statics.findMatchingWorkers = async function(jobId, options = {}) {
  const job = await this.findById(jobId).populate('clientProfile');
  
  if (!job) {
    throw new Error('Job not found');
  }
  
  if (!job.isReadyToPost) {
    throw new Error('Job is missing required information for matching');
  }
  
  const limit = options.limit || 50;
  const includeScore = options.includeScore !== false;
  const WorkerProfile = mongoose.model('WorkerProfile');

  // Query WorkerProfile via denormalized matchIndex (not legacy User shapes)
  const matchQuery = {
    onboardingComplete: true,
    'profileCompleteness.percentage': { $gte: 80 },
  };

  const skills =
    job.workerCriteria?.required?.skills?.length > 0
      ? job.workerCriteria.required.skills
      : job.supportDetails?.categories || [];

  if (skills.length > 0) {
    matchQuery['matchIndex.skillTags'] = {
      $in: skills.map((s) => new RegExp(String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')),
    };
  }

  const bg = job.workerCriteria?.required?.backgroundCheck;
  if (bg?.required) {
    const type = bg.type || 'none';
    if (type === 'ndis_screening' || type === 'all') {
      matchQuery['matchIndex.hasNdisScreening'] = true;
    }
    if (type === 'police_check' || type === 'all') {
      matchQuery['matchIndex.hasPoliceCheck'] = true;
    }
    if (type === 'working_with_children' || type === 'all') {
      matchQuery['matchIndex.hasWwcc'] = true;
    }
  }

  if (job.workerCriteria?.required?.experienceLevel &&
      job.workerCriteria.required.experienceLevel !== 'any') {
    const yearsMap = { entry: 0, intermediate: 1, experienced: 3, expert: 5 };
    const minYears = yearsMap[job.workerCriteria.required.experienceLevel] ?? 0;
    matchQuery['matchIndex.yearsExperience'] = { $gte: minYears };
  }

  let workers = await WorkerProfile.find(matchQuery)
    .select(
      'firstName lastName skillTags expectedHourlyRate languages availability matchIndex verificationStatus ratings profileCompleteness biography user'
    )
    .populate('user', 'firstName lastName profilePicture')
    .limit(limit * 2)
    .lean();

  if (includeScore && workers.length > 0) {
    workers = workers.map((worker) => {
      const score = calculateJobWorkerMatchScore(job, worker);
      return {
        ...worker,
        matchScore: score.total,
        matchBreakdown: score.breakdown,
      };
    });

    workers.sort((a, b) => {
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      return (b.ratings?.average || 0) - (a.ratings?.average || 0);
    });

    workers = workers.slice(0, limit);
  } else {
    workers.sort(
      (a, b) => (b.matchIndex?.matchabilityScore || 0) - (a.matchIndex?.matchabilityScore || 0)
    );
    workers = workers.slice(0, limit);
  }

  return workers;
};

/** Score a WorkerProfile (+ matchIndex) against a Job — replaces User-shaped scorer. */
function calculateJobWorkerMatchScore(job, worker) {
  const mi = worker.matchIndex || {};
  const breakdown = {
    skillsMatch: 0,
    regionsMatch: 0,
    experienceMatch: 0,
    locationMatch: 0,
    backgroundCheckMatch: 0,
  };
  let weighted = 0;
  let totalWeight = 0;

  const jobSkills = job.workerCriteria?.required?.skills?.length
    ? job.workerCriteria.required.skills
    : job.supportDetails?.categories || [];
  const workerSkills = mi.skillTags?.length ? mi.skillTags : worker.skillTags || [];

  if (jobSkills.length > 0 && workerSkills.length > 0) {
    const js = new Set(jobSkills.map((s) => String(s).toLowerCase()));
    const ws = new Set(workerSkills.map((s) => String(s).toLowerCase()));
    const common = [...js].filter((s) => ws.has(s));
    breakdown.skillsMatch = (common.length / js.size) * 100;
    weighted += breakdown.skillsMatch * 2;
    totalWeight += 2;
  }

  const regions = job.supportDetails?.serviceRegions || [];
  const suburb = (mi.suburb || worker.availability?.suburb || '').toLowerCase();
  if (regions.length > 0 && suburb) {
    const hit = regions.some((r) => suburb.includes(String(r).toLowerCase()));
    breakdown.regionsMatch = hit ? 100 : 40;
    weighted += breakdown.regionsMatch;
    totalWeight += 1;
  }

  const years = mi.yearsExperience || 0;
  if (years >= 5) breakdown.experienceMatch = 100;
  else if (years >= 3) breakdown.experienceMatch = 85;
  else if (years >= 1) breakdown.experienceMatch = 70;
  else breakdown.experienceMatch = 50;
  weighted += breakdown.experienceMatch * 1.5;
  totalWeight += 1.5;

  let bgScore = 50;
  const bg = job.workerCriteria?.required?.backgroundCheck;
  if (bg?.required) {
    const type = bg.type || 'none';
    let ok = true;
    if ((type === 'ndis_screening' || type === 'all') && !mi.hasNdisScreening) ok = false;
    if ((type === 'police_check' || type === 'all') && !mi.hasPoliceCheck) ok = false;
    if ((type === 'working_with_children' || type === 'all') && !mi.hasWwcc) ok = false;
    bgScore = ok ? 100 : 0;
  } else if (mi.hasNdisScreening || mi.hasPoliceCheck) {
    bgScore = 80;
  }
  breakdown.backgroundCheckMatch = bgScore;
  weighted += bgScore;
  totalWeight += 1;

  breakdown.locationMatch = suburb ? 70 : 40;
  weighted += breakdown.locationMatch;
  totalWeight += 1;

  const total = totalWeight > 0 ? weighted / totalWeight : 0;
  return {
    total: Math.round(Math.min(100, Math.max(0, total)) * 10) / 10,
    breakdown,
  };
}

/**
 * Calculate match score between job and worker
 * Multi-factor scoring algorithm for intelligent matching
 * 
 * Scoring weights:
 * - Skills Match: 2x (most important)
 * - Service Regions: 1x
 * - Experience Level: 1.5x
 * - Gender Preference: 0.5x (bonus)
 * - Location Proximity: 1x (if coordinates available)
 * - Background Check: 1x (required)
 * - Vehicle Requirement: 0.5x
 * 
 * Total weight: 7.5
 * 
 * @param {Object} job - Job document
 * @param {Object} worker - Worker document
 * @returns {Object} Score object with total (0-100) and breakdown
 */
function calculateMatchScore(job, worker) {
  let totalScore = 0;
  const breakdown = {
    skillsMatch: 0,
    regionsMatch: 0,
    experienceMatch: 0,
    genderMatch: 0,
    locationMatch: 0,
    backgroundCheckMatch: 0,
    vehicleMatch: 0
  };
  
  // 1. Skills Match (weight: 2x) - Most important
  if (job.workerCriteria?.required?.skills?.length > 0 && worker.skills?.list) {
    const jobSkills = new Set(job.workerCriteria.required.skills);
    const workerSkills = new Set(worker.skills.list || []);
    const commonSkills = [...jobSkills].filter(s => workerSkills.has(s));
    breakdown.skillsMatch = (commonSkills.length / jobSkills.size) * 100;
    totalScore += breakdown.skillsMatch * 2;
  }
  
  // 2. Service Regions Match (weight: 1x)
  if (job.supportDetails?.serviceRegions?.length > 0 && worker.serviceAreas) {
    const jobRegions = new Set(job.supportDetails.serviceRegions);
    const workerRegions = new Set(worker.serviceAreas || []);
    const commonRegions = [...jobRegions].filter(r => workerRegions.has(r));
    breakdown.regionsMatch = (commonRegions.length / jobRegions.size) * 100;
    totalScore += breakdown.regionsMatch;
  }
  
  // 3. Experience Level Match (weight: 1.5x)
  // Uses level difference with degradation (not just >= check)
  if (job.workerCriteria?.required?.experienceLevel && 
      job.workerCriteria.required.experienceLevel !== 'any') {
    const levelMap = { 
      'entry': 0, 
      'intermediate': 1, 
      'experienced': 2, 
      'expert': 3 
    };
    const jobLevel = levelMap[job.workerCriteria.required.experienceLevel] ?? 0;
    const workerLevel = levelMap[worker.experienceLevel] ?? 0;
    const levelDiff = Math.abs(jobLevel - workerLevel);
    
    // Degrade score by level difference (33.3% per level)
    breakdown.experienceMatch = Math.max(0, 100 - levelDiff * 33.3);
    totalScore += breakdown.experienceMatch * 1.5;
  }
  
  // 4. Gender Preference Match (weight: 0.5x) - Bonus only
  if (job.workerCriteria?.preferred?.gender &&
      job.workerCriteria.preferred.gender !== 'any' &&
      worker.gender) {
    breakdown.genderMatch = 
      job.workerCriteria.preferred.gender === worker.gender ? 100 : 0;
    totalScore += breakdown.genderMatch * 0.5;
  }
  
  // 5. Location Proximity (weight: 1x) - If coordinates available
  // Uses Haversine formula with degradation over distance
  if (job.location?.coordinates?.length === 2 && 
      worker.coordinates?.length === 2) {
    const [lng1, lat1] = job.location.coordinates;
    const [lng2, lat2] = worker.coordinates;
    
    // Haversine formula for distance calculation
    const toRad = deg => (deg * Math.PI) / 180;
    const R = 6371; // Earth's radius in km
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 +
              Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
              Math.sin(dLon / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;
    
    // Degrade score over distance (100km = 0%, closer = higher score)
    breakdown.locationMatch = Math.max(0, 100 - Math.min(distance, 100));
    totalScore += breakdown.locationMatch;
  }
  
  // 6. Background Check Match (weight: 1x) - Required
  if (job.workerCriteria?.required?.backgroundCheck?.required) {
    breakdown.backgroundCheckMatch = worker.hasBackgroundCheck ? 100 : 0;
    totalScore += breakdown.backgroundCheckMatch;
  }
  
  // 7. Vehicle Requirement Match (weight: 0.5x)
  if (job.workerCriteria?.required?.physical?.requiresOwnVehicle) {
    breakdown.vehicleMatch = worker.hasOwnVehicle ? 100 : 0;
    totalScore += breakdown.vehicleMatch * 0.5;
  }
  
  // Normalize score using total weighted sum
  const totalWeighted = 2 + 1 + 1.5 + 0.5 + 1 + 1 + 0.5; // = 7.5
  const normalizedTotal = totalScore / totalWeighted;
  
  return {
    total: Math.round(normalizedTotal),
    breakdown
  };
}

/**
 * Calculate distance between two coordinates (Haversine formula)
 * Returns distance in kilometers
 * 
 * @param {Array} coord1 - [longitude, latitude]
 * @param {Array} coord2 - [longitude, latitude]
 * @returns {Number} Distance in kilometers
 */
function calculateDistance(coord1, coord2) {
  const toRad = deg => (deg * Math.PI) / 180;
  const R = 6371; // Earth's radius in km
  const [lng1, lat1] = coord1;
  const [lng2, lat2] = coord2;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lng2 - lng1);
  const a = 
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// ═══════════════════════════════════════════════════════════════════
// INSTANCE METHODS
// ═══════════════════════════════════════════════════════════════════

/**
 * Validate if job is ready for posting
 * 
 * @returns {Object} Validation result with isValid, errors, and warnings
 */
jobSchema.methods.validateForPosting = function() {
  const errors = [];
  const warnings = [];
  
  // Check required fields
  if (!this.title) errors.push('Title is required');
  if (!this.description) errors.push('Description is required');
  if (!this.location?.suburb) errors.push('Location suburb is required');
  if (!this.location?.state) errors.push('Location state is required');
  if (!this.startDate) errors.push('Start date is required');
  if (!this.hourlyRate?.min) errors.push('Minimum hourly rate is required');
  if (!this.hourlyRate?.max) errors.push('Maximum hourly rate is required');
  
  // Check support details
  if (!this.supportDetails?.categories?.length) {
    errors.push('At least one support category is required');
  }
  if (!this.supportDetails?.serviceRegions?.length) {
    errors.push('At least one service region is required');
  }
  
  // Check worker criteria
  if (!this.workerCriteria?.required?.skills?.length) {
    warnings.push('Consider adding required skills for better matching');
  }
  
  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
};

/**
 * Add applicant to job with automatic match scoring
 * 
 * @param {String} workerId - Worker ID applying for job
 * @param {Object} worker - Worker document (optional, will fetch if not provided)
 * @returns {Promise<Job>} Updated job
 */
jobSchema.methods.addApplicant = async function(workerId, worker = null) {
  // Check if worker already applied
  const alreadyApplied = this.applicants.some(
    a => a.worker.toString() === workerId.toString()
  );
  
  if (alreadyApplied) {
    const err = new Error('You have already applied for this job.');
    err.statusCode = 409;
    err.isOperational = true;
    err.code = 'ALREADY_APPLIED';
    throw err;
  }
  
  // Fetch WorkerProfile if not provided (matchIndex-based scoring)
  if (!worker) {
    const WorkerProfile = mongoose.model('WorkerProfile');
    worker = await WorkerProfile.findOne({
      $or: [{ _id: workerId }, { user: workerId }],
    }).lean();
    if (!worker) {
      throw new Error('Worker profile not found');
    }
  }
  
  // Calculate match score if worker data available
  let matchScore = null;
  let matchFactors = null;
  
  if (worker) {
    const scoreResult = calculateJobWorkerMatchScore(this, worker);
    matchScore = scoreResult.total;
    matchFactors = {
      skillsMatch: scoreResult.breakdown.skillsMatch,
      experienceMatch: scoreResult.breakdown.experienceMatch,
      locationMatch: scoreResult.breakdown.locationMatch,
      culturalFit: scoreResult.breakdown.backgroundCheckMatch,
    };
  }
  
  this.applicants.push({
    worker: workerId,
    appliedAt: new Date(),
    status: 'pending',
    matchScore: matchScore,
    matchFactors: matchFactors
  });
  
  return this.save();
};

/**
 * Worker withdraws their own application (pending / shortlisted only).
 *
 * @param {String} workerId - Worker user id
 * @returns {Promise<Job>} Updated job
 */
jobSchema.methods.withdrawApplicant = async function(workerId) {
  const index = this.applicants.findIndex(
    (applicant) => applicant.worker.toString() === workerId.toString()
  );

  if (index === -1) {
    const err = new Error('You have not applied for this job.');
    err.statusCode = 404;
    err.isOperational = true;
    err.code = 'APPLICATION_NOT_FOUND';
    throw err;
  }

  const applicant = this.applicants[index];
  const status = String(applicant.status || 'pending').toLowerCase();

  if (status === 'hired') {
    const err = new Error('This application was already accepted and cannot be withdrawn.');
    err.statusCode = 400;
    err.isOperational = true;
    err.code = 'APPLICATION_LOCKED';
    throw err;
  }

  if (status === 'rejected') {
    const err = new Error('This application was already closed by the client.');
    err.statusCode = 400;
    err.isOperational = true;
    err.code = 'APPLICATION_CLOSED';
    throw err;
  }

  this.applicants.splice(index, 1);
  return this.save();
};

/**
 * Update applicant status
 * 
 * @param {String} workerId - Worker ID
 * @param {String} newStatus - New status ('pending', 'shortlisted', 'rejected', 'hired')
 * @param {String} notes - Optional notes
 * @returns {Promise<Job>} Updated job
 */
jobSchema.methods.updateApplicantStatus = async function(workerId, newStatus, notes = '') {
  const applicant = this.applicants.find(
    a => a.worker.toString() === workerId.toString()
  );
  
  if (!applicant) {
    throw new Error('Applicant not found');
  }
  
  applicant.status = newStatus;
  if (notes) applicant.notes = notes;
  
  // If hired, set as selected worker and change job status
  if (newStatus === 'hired') {
    this.selectedWorker = workerId;
    this.status = 'filled';
  }
  
  return this.save();
};

/**
 * Clone job for reposting
 * Creates a new job based on existing one (useful for recurring jobs)
 * 
 * @param {Object} options - Cloning options
 * @param {Boolean} options.resetDates - Reset startDate and endDate (default: true)
 * @param {Boolean} options.resetExpiry - Reset expiresAt (default: true)
 * @returns {Object} Cloned job data (ready for new job creation)
 */
jobSchema.methods.cloneForReposting = function(options = {}) {
  const cloned = this.toObject();
  
  // Remove fields that shouldn't be cloned
  delete cloned._id;
  delete cloned.createdAt;
  delete cloned.updatedAt;
  delete cloned.applicants;
  delete cloned.selectedWorker;
  delete cloned.viewCount;
  delete cloned.preFilledFromProfile;
  delete cloned.lastStatusChangeAt;
  delete cloned.slug; // Will be auto-generated
  
  // Reset status
  cloned.status = 'draft';
  
  // Link to original job
  cloned.repostedFrom = this._id;
  
  // Reset dates if requested (default: true)
  if (options.resetDates !== false) {
    delete cloned.startDate;
    delete cloned.endDate;
    if (cloned.recurrence?.until) {
      delete cloned.recurrence.until;
    }
  }
  
  // Reset expiry if requested (default: true)
  if (options.resetExpiry !== false) {
    delete cloned.expiresAt;
  }
  
  return cloned;
};

/**
 * Sanitize job data for public API responses
 * Removes internal/sensitive fields
 * 
 * @returns {Object} Sanitized job object
 */
jobSchema.methods.toPublic = function() {
  const obj = this.toObject();
  
  // Remove internal/sensitive fields
  delete obj.__v;
  delete obj.preFilledFromProfile;
  delete obj.viewCount; // Optional: hide view count from public
  
  return obj;
};

// ═══════════════════════════════════════════════════════════════════
// MIDDLEWARE
// ═══════════════════════════════════════════════════════════════════

/**
 * Pre-save: Auto-generate slug from title
 * Creates URL-friendly slug for clean job URLs
 * Note: For new documents, slug will be finalized in post-save hook
 */
jobSchema.pre('save', function(next) {
  // Auto-generate slug if not set and title exists
  if (!this.slug && this.title) {
    const slugBase = this.title
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '') // Remove special characters
      .replace(/\s+/g, '-')     // Replace spaces with hyphens
      .replace(/-+/g, '-')      // Replace multiple hyphens with single
      .substring(0, 50);        // Limit length
    
    // For existing documents, use _id
    // For new documents, use temporary slug (will be updated in post-save)
    if (this._id) {
      const uniqueSuffix = this._id.toString().slice(-6);
      this.slug = `${slugBase}-${uniqueSuffix}`;
    } else {
      // Temporary slug for new documents
      this.slug = `${slugBase}-${Date.now().toString().slice(-6)}`;
    }
  }
  
  next();
});

/**
 * Pre-save: Calculate expiry date if not set
 * Defaults to 30 days from creation
 */
jobSchema.pre('save', function(next) {
  // Set default expiry to 30 days from creation if not specified
  if (!this.expiresAt && this.isNew) {
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + 30);
    this.expiresAt = expiryDate;
  }
  
  // Track status changes
  if (this.isModified('status')) {
    this.lastStatusChangeAt = new Date();
  }
  
  // Validate coordinates if inPerson is true
  if (this.serviceDelivery?.inPerson && !this.location?.coordinates?.length) {
    // Warning: in-person jobs should have coordinates for location-based matching
    // This is a warning, not an error (coordinates are optional but recommended)
  }
  
  next();
});

/**
 * Pre-save: Auto-populate clientProfile from employer if not set
 * Ensures clientProfile is always linked to the job
 */
jobSchema.pre('save', async function(next) {
  if (!this.clientProfile && this.employer) {
    try {
      const ClientProfile = mongoose.model('ClientProfile');
      const profile = await ClientProfile.findOne({ user: this.employer });
      if (profile) {
        this.clientProfile = profile._id;
      }
    } catch (error) {
      return next(error);
    }
  }
  next();
});

/**
 * Post-save: Finalize slug and queue notifications
 * 
 * 1. Finalizes slug with actual _id for new documents
 * 2. Queues job events for background processing
 */
jobSchema.post('save', async function(doc) {
  try {
    // 1. Finalize slug with actual _id if needed
    if (doc.slug && !doc.slug.includes(doc._id.toString().slice(-6))) {
      const slugBase = doc.slug.split('-').slice(0, -1).join('-');
      const uniqueSuffix = doc._id.toString().slice(-6);
      doc.slug = `${slugBase}-${uniqueSuffix}`;
      await doc.save({ validateBeforeSave: false }); // Save without validation to avoid loops
    }
    
    // 2. Queue job events for background processing
    // Examples:
    // - Send notification when job status changes
    // - Update search index
    // - Trigger webhook for integrations
    // - Update analytics
    
    // This is a placeholder - implement based on your notification system
    // Example: 
    // const { jobEventQueue } = require('../services/eventQueue');
    // jobEventQueue.add({ 
    //   type: 'job_saved', 
    //   jobId: doc._id, 
    //   status: doc.status,
    //   employer: doc.employer,
    //   clientProfile: doc.clientProfile
    // });
    
    // Log for debugging (remove in production or use proper logger)
    if (process.env.NODE_ENV === 'development') {
      console.log(`Job ${doc._id} saved with status: ${doc.status}`);
    }
  } catch (error) {
    // Don't throw - post-save hooks shouldn't break save operation
    console.error('Error in job post-save hook:', error);
  }
});

module.exports = mongoose.model('Job', jobSchema);
