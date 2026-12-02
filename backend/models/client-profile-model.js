	/**
	 * ═══════════════════════════════════════════════════════════════════════════════
	 * CLIENT PROFILE MODEL — Support Worker Talent Pool Platform
	 * ═══════════════════════════════════════════════════════════════════════════════
	 * 
	 * Production-ready client profile system for talent pool/marketplace platform:
	 * - Individual clients & organizations (both are clients)
	 * - One-step minimal onboarding (basic info only)
	 * - Subscription & payment tracking (platform revenue model)
	 * - Document verification (optional, admin can request)
	 * - Admin-manageable completeness percentage
	 * - Multi-user organization management
	 * - Audit trail & soft delete
	 * 
	 * BUSINESS MODEL:
	 * - Clients post jobs with requirements (stored in Job model)
	 * - Platform charges subscription OR per-job fees
	 * - Platform matches workers based on job requirements
	 * - We do NOT handle client-to-worker payments (that's between them)
	 * 
	 * Design Philosophy:
	 * - Minimal onboarding: Basic info only (location, account type, org details)
	 * - Job requirements: All stored in Job model (not profile preferences)
	 * - Admin flexibility: Can request documents, set custom completeness
	 * - Subscription management: Track platform revenue (subscription/per-job)
	 * - Production-ready: Robust, scalable, well-indexed
	 * 
	 * @module models/client-profile-model
	 */

	const mongoose = require('mongoose');
	const { logger } = require('../config/logger');
const NotificationService = require('../services/notificationService');
const clientAuditService = require('../services/clientAuditService');
const User = require('./user-model');

	// ═══════════════════════════════════════════════════════════════════════════════
	// ENUMS & CONSTANTS
	// ═══════════════════════════════════════════════════════════════════════════════

	/**
	 * Account types supported in the system
	 * - individual: Single person receiving NDIS support
	 * - organization: Care provider organization managing multiple clients
	 * - government: Future support for government agencies
	 * - nonprofit: Future support for charitable organizations
	 * - agency: Future support for care coordination agencies
	 */
	const ACCOUNT_TYPES = ['individual', 'organization', 'government', 'nonprofit', 'agency'];

	/**
	 * Profile status workflow for admin approval process
	 * Flow: draft → submitted → verified → active
	 * Alternative: draft → unverified → submitted → verified → active
	 * Rejection flow: (any) → rejected → draft (resubmission)
	 */
	const ONBOARDING_STATUS = ['draft', 'unverified', 'submitted', 'verified', 'rejected', 'active'];

	// NDIS support categories for service matching
	const SUPPORT_CATEGORIES = [
		'core_supports',
		'capacity_building',
		'capital_supports',
		'support_coordination',
		'community_participation',
	];

	// Worker preference enums
	const PREFERRED_WORKER_GENDER = ['any', 'male', 'female', 'non-binary'];

	// Availability scheduling
	const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
	const TIME_SLOTS = ['morning', 'afternoon', 'evening'];

	// Dietary restrictions for cultural matching
	const DIETARY_RESTRICTIONS = [
		'vegetarian', 'vegan', 'halal', 'kosher', 'gluten_free',
		'dairy_free', 'diabetic', 'low_sodium', 'no_seafood',
		'allergies', 'other'
	];

	/**
	 * Communication preferences for contact management
	 * Used for: Notifications, support requests, marketing
	 */
	const COMMUNICATION_METHODS = ['email', 'sms', 'phone', 'portal'];

	/**
	 * Document types for verification & compliance
	 * Extensible for future requirements (insurance, certifications, etc.)
	 */
	const DOCUMENT_TYPES = [
		'ID', 'Driving_Licence', 'NDIS_Plan', 'ABN_Certificate', 'Insurance',
		'Consent_Form', 'Medical_Records', 'Other'
	];

	/**
	 * Funding types for billing & payment processing
	 */
	const FUNDING_TYPES = [
		'self_funded', 'plan_managed', 'agency_managed',
		'private_insurance', 'government', 'other'
	];

	/**
	 * Payment methods for invoice generation
	 */
	const PAYMENT_METHODS = [
		'invoice', 'credit_card', 'direct_debit', 'manual', 'other'
	];

	// ─────────────────────────────────────────────

	// SCHEMA DEFINITION

	// ─────────────────────────────────────────────

	const clientProfileSchema = new mongoose.Schema(

		{

			user: {

				type: mongoose.Schema.Types.ObjectId,

				ref: 'User',

				required: true,

				unique: true,

			},

			// ─── STEP 1: Basic Information ───────────────────────────
			/**
			 * FIELD-LEVEL EDIT PERMISSIONS (Industry Standard Approach):
			 * 
			 * RESTRICTED FIELDS (locked after verification):
			 * - accountType: Cannot change after verification (compliance - tied to business registration)
			 * - organizationName: Legal entity name locked after verification (business registration)
			 * - abn: Australian Business Number locked after verification (legal identifier)
			 * 
			 * ALWAYS EDITABLE FIELDS (editable at any status):
			 * - ndisNumber: Can change (new plans, updates)
			 * - address: Can change (people move)
			 * - emergencyContact: Can change (contacts change over time)
			 * 
			 * This approach balances:
			 * - Compliance: Core business identifiers remain stable after verification
			 * - Flexibility: Operational information can be updated as needed
			 * - Audit Trail: All changes tracked in changeHistory for compliance
			 */

			accountType: {

				type: String,

				enum: ACCOUNT_TYPES,

				required: true,
				// Note: This field is RESTRICTED after verification (see clientProfileManagement controller)

			},

			organizationName: {

				type: String,

				trim: true,

				validate: {

					validator: function (v) {

						if (this.accountType === 'organization')

							return Boolean(v && v.trim());

						return true;

					},

					message:

						'organizationName is required for organization accountType',

				},
				// Note: This field is RESTRICTED after verification (see clientProfileManagement controller)

			},

			abn: {

				type: String,

				trim: true,

				validate: {

					validator: function (v) {

						if (this.accountType === 'organization')

							return Boolean(v && v.trim());

						return true;

					},

					message: 'ABN is required for organization accountType',

				},
				// Note: This field is RESTRICTED after verification (see clientProfileManagement controller)

			},

			ndisNumber: { 
				type: String, 
				trim: true,
				// Note: This field is ALWAYS EDITABLE (can be updated at any status)
			},

			address: {

				street: { type: String, required: true, trim: true },

				suburb: { type: String, required: true, trim: true },

				state: { type: String, required: true, trim: true },

				postcode: { type: String, required: true, trim: true },

				// Optional: Geolocation coordinates for MongoDB 2dsphere geospatial queries
				// Format: [longitude, latitude] - MongoDB 2dsphere requires this order
				// Used for: Finding nearby support workers, distance-based matching
				// Note: Create 2dsphere index separately: db.clientprofiles.createIndex({ "address.coordinates": "2dsphere" })
				coordinates: {
					type: [Number],
					validate: {
						validator: function(v) {
							// If coordinates are provided, must be exactly 2 numbers [longitude, latitude]
							if (!v || v.length === 0) return true // Optional field
							if (v.length !== 2) return false
							// Validate longitude: -180 to 180
							if (v[0] < -180 || v[0] > 180) return false
							// Validate latitude: -90 to 90
							if (v[1] < -90 || v[1] > 90) return false
							return true
						},
						message: 'Coordinates must be [longitude, latitude] with valid ranges'
					}
				},
				// Note: This field is ALWAYS EDITABLE (can be updated at any status - people move)

			},

			emergencyContact: {
				name: { type: String, trim: true },
				phone: { type: String, trim: true },
				// Note: This field is ALWAYS EDITABLE (can be updated at any status - contacts change)
			},

			// ═══════════════════════════════════════════════════════════════════
			// ENTERPRISE FIELDS (Optional - Can be added post-onboarding)
			// ═══════════════════════════════════════════════════════════════════

			/**
			 * Communication Preferences
			 * Controls how and when the client wants to be contacted
			 * Used for: Notifications, reminders, marketing, accessibility
			 */
			contactPreferences: {
				preferredMethod: {
					type: String,
					enum: COMMUNICATION_METHODS,
					default: 'email',
				},
				preferredLanguage: {
					type: String,
					trim: true,
					default: 'English',
				},
				// Accessibility needs for inclusive communication
				accessibilityNeeds: [{ type: String, trim: true }], // e.g., "large text", "screen reader", "sign language"
				communicationNotes: { type: String, trim: true },
			},

			/**
			 * Document Management & Compliance
			 * Stores verification documents with expiry tracking
			 * Admin can verify documents and set expiration reminders
			 * Supports Cloudinary integration with publicId for asset management
			 */
			documents: [
				{
					type: {
						type: String,
						enum: DOCUMENT_TYPES,
						required: true,
					},
					title: { type: String, trim: true }, // Human-readable document title
					url: { type: String, required: true }, // Cloud storage URL (Cloudinary/S3)
					publicId: { type: String, trim: true }, // Cloudinary public_id for asset management
					fileName: { type: String, trim: true }, // Original filename
					fileSize: { type: Number }, // File size in bytes
					mimeType: { type: String, trim: true }, // e.g., "application/pdf", "image/jpeg"
					// OCR / identity fields (optional — filled from Document Intelligence)
					number: { type: String, trim: true }, // Licence / policy / document number
					issuer: { type: String, trim: true },
					country: { type: String, trim: true },
					holderName: { type: String, trim: true }, // Name printed on the document
					issuedAt: { type: Date },
					verified: { type: Boolean, default: false },
					verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
					verifiedAt: { type: Date },
					uploadedAt: { type: Date, default: Date.now },
					uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
					expiresAt: { type: Date }, // For documents with expiration (insurance, plans, ID)
					notes: { type: String, trim: true },
				},
			],

			
			engagementMetrics: {
				lastLogin: { type: Date },
				totalLogins: { type: Number, default: 0 },
				jobsPosted: { type: Number, default: 0 },
				jobsActive: { type: Number, default: 0 },
				workersContacted: { type: Number, default: 0 },
				messagesExchanged: { type: Number, default: 0 },
				lastJobPostedAt: { type: Date },
				lastWorkerContactedAt: { type: Date },
				profileViewCount: { type: Number, default: 0 }, // How many workers viewed this client
				averageResponseTime: { type: Number }, // In minutes
			},

			/**
			 * Legal Consents & Preferences
			 * GDPR/Privacy compliance tracking
			 * Records user consent for various data processing activities
			 */
			consents: {
				dataSharing: { type: Boolean, default: false }, // Share profile with workers
				// thirdPartyAccess: { type: Boolean, default: false }, // Allow third-party integrations
				marketingEmails: { type: Boolean, default: false },
				analyticsTracking: { type: Boolean, default: true },
				consentVersion: { type: String, default: '1.0' }, // Track consent policy version
				lastUpdated: { type: Date, default: Date.now },
			},

			/**
			 * Organization Multi-User Management
			 * For organization accounts: manage team members with role-based access
			 * Enables delegation and collaborative profile management
			 */
			organizationMembers: [
				{
					user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
					role: {
						type: String,
						enum: ['owner', 'manager', 'staff', 'viewer'],
						default: 'staff',
					},
					permissions: {
						canEditProfile: { type: Boolean, default: false },
						canPostJobs: { type: Boolean, default: false },
						canManageWorkers: { type: Boolean, default: false },
						canViewDocuments: { type: Boolean, default: true },
						canManageTeam: { type: Boolean, default: false }, // Add/remove members
					},
					invitedAt: { type: Date, default: Date.now },
					invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
					joinedAt: { type: Date },
					status: {
						type: String,
						enum: ['pending', 'active', 'inactive', 'removed'],
						default: 'pending',
					},
				},
			],

			/**
			 * Email invitations for people who do not yet have an account.
			 * Accept via token after they register/login with the same email.
			 */
			pendingEmailInvitations: [
				{
					email: { type: String, required: true, trim: true, lowercase: true },
					role: {
						type: String,
						enum: ['owner', 'manager', 'staff', 'viewer'],
						default: 'staff',
					},
					permissions: {
						canEditProfile: { type: Boolean, default: false },
						canPostJobs: { type: Boolean, default: false },
						canManageWorkers: { type: Boolean, default: false },
						canViewDocuments: { type: Boolean, default: true },
						canManageTeam: { type: Boolean, default: false },
					},
					tokenHash: { type: String, required: true, select: false },
					invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
					invitedAt: { type: Date, default: Date.now },
					expiresAt: { type: Date, required: true },
				},
			],

			/**
			 * Change History & Field-Level Audit Trail
			 * Tracks per-field changes for detailed accountability and compliance
			 * Useful for admin dashboards showing "profile change history" or compliance audits
			 */
			changeHistory: [
				{
					field: { type: String, required: true, trim: true }, // Field path (e.g., "preferences.supportCategories")
					oldValue: { type: mongoose.Schema.Types.Mixed }, // Previous value
					newValue: { type: mongoose.Schema.Types.Mixed }, // New value
					changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
					changedAt: { type: Date, default: Date.now },
					reason: { type: String, trim: true }, // Optional reason for change
					changeType: {
						type: String,
						enum: ['create', 'update', 'delete', 'status_change'],
						default: 'update',
					},
				},
			],

			/**
			 * Admin Notes & Comments System
			 * Allows admins or internal staff to leave review comments per profile
			 * Great for workflows where multiple reviewers collaborate or communicate before approval
			 */
			adminNotes: [
				{
					author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
					note: { type: String, required: true, trim: true },
					visibility: {
						type: String,
						enum: ['internal', 'public'],
						default: 'internal',
					}, // internal: only admins, public: visible to client
					createdAt: { type: Date, default: Date.now },
					updatedAt: { type: Date },
					isResolved: { type: Boolean, default: false }, // For tracking action items
				},
			],

			/**
			 * AI/ML Metadata & Recommendations
			 * To integrate machine learning models later (e.g., worker matching or churn prediction)
			 * Enables data-driven personalization and predictive analytics
			 */
			aiMetadata: {
				riskScore: { type: Number, min: 0, max: 1 }, // e.g., churn likelihood (0-1)
				matchScore: { type: Number, min: 0, max: 1 }, // worker-client compatibility score (0-1)
				lastAnalyzedAt: { type: Date }, // When ML analysis was last run
				modelVersion: { type: String, trim: true }, // ML model version used
				recommendations: [{ type: String, trim: true }], // AI-generated recommendations
				insights: { type: mongoose.Schema.Types.Mixed }, // Additional ML insights (JSON)
			},

			/**
			 * Localization & Timezone Settings
			 * Helps for international expansion or region-aware scheduling
			 * Ensures proper date/time formatting and currency display
			 */
			localeSettings: {
				timezone: {
					type: String,
					default: 'Australia/Sydney',
					trim: true,
				}, // IANA timezone (e.g., "Australia/Sydney", "America/New_York")
				currency: {
					type: String,
					default: 'AUD',
					trim: true,
					uppercase: true,
				}, // ISO 4217 currency code
				locale: {
					type: String,
					default: 'en-AU',
					trim: true,
				}, // BCP 47 locale tag (e.g., "en-AU", "en-US")
				dateFormat: {
					type: String,
					default: 'DD/MM/YYYY',
					trim: true,
				}, // Date format preference
			},

			/**
			 * Notification channel preferences (settings).
			 * Distinct from inbox read-state — controls what the client wants to receive.
			 */
			notificationPreferences: {
				email: {
					sessionReminders: { type: Boolean, default: true },
					timesheetUpdates: { type: Boolean, default: true },
					progressNoteUpdates: { type: Boolean, default: true },
					matchingAlerts: { type: Boolean, default: true },
					documentAlerts: { type: Boolean, default: true },
					billingAlerts: { type: Boolean, default: true },
					marketing: { type: Boolean, default: false },
				},
				sms: {
					sessionReminders: { type: Boolean, default: false },
					urgentAlerts: { type: Boolean, default: true },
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

			/**
			 * ═══════════════════════════════════════════════════════════════════
			 * SUBSCRIPTION & PAYMENT TRACKING (Platform Revenue Model)
			 * ═══════════════════════════════════════════════════════════════════
			 * 
			 * TALENT POOL BUSINESS MODEL:
			 * - Clients (individual/organization) pay subscription OR per-job fees
			 * - Platform charges clients for access to worker matching
			 * - We do NOT handle client-to-worker payments (that's between them)
			 * 
			 * This tracks:
			 * - Subscription status and billing cycle
			 * - Per-job posting fees (if applicable)
			 * - Payment history for platform services
			 */
			subscription: {
				// Subscription plan type
				planType: {
					type: String,
					enum: ['subscription', 'pay_per_job', 'trial', 'none'],
					default: 'none'
				},
				// Subscription plan details (if subscription-based)
				planName: { type: String, trim: true }, // e.g., "Basic", "Professional", "Enterprise"
				planId: { type: String, trim: true }, // Reference to subscription plan
				// Billing cycle
				billingCycle: {
					type: String,
					enum: ['monthly', 'quarterly', 'yearly', 'one_time'],
					default: 'monthly'
				},
				// Subscription status
				status: {
					type: String,
					enum: ['active', 'inactive', 'cancelled', 'expired', 'trial'],
					default: 'inactive'
				},
				// Subscription dates
				startDate: { type: Date },
				endDate: { type: Date },
				renewalDate: { type: Date },
				cancelledAt: { type: Date },
				// Pricing
				monthlyPrice: { type: Number, min: 0 },
				perJobPrice: { type: Number, min: 0 }, // Price per job posting (if pay-per-job)
				// Payment method on file
				paymentMethodId: { type: String, trim: true }, // Reference to payment method
				// Usage tracking
				jobsPostedThisMonth: { type: Number, default: 0 },
				jobsPostedThisCycle: { type: Number, default: 0 },
				lastJobPostedAt: { type: Date },
				// Notes
				notes: { type: String, trim: true }
			},
		

			/**
			 * System Flags & Business Logic Control
			 * For background processes or business logic control
			 * Enables background jobs or admin dashboards to automatically highlight accounts
			 */
			flags: {
				needsReverification: { type: Boolean, default: false }, // Profile needs re-verification
				duplicateDetected: { type: Boolean, default: false }, // Potential duplicate profile detected
				manualReviewRequired: { type: Boolean, default: false }, // Requires manual admin review
				highValueClient: { type: Boolean, default: false }, // High-value client flag
				prioritySupport: { type: Boolean, default: false }, // Priority support required
				onHold: { type: Boolean, default: false }, // Account temporarily on hold
				flaggedReason: { type: String, trim: true }, // Reason for flagging
				flaggedAt: { type: Date }, // When flag was set
				flaggedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // Who set the flag
			},

			/**
			 * Cached matching readiness (ops console). Source of truth remains computeClientReadiness.
			 */
			readinessSummary: {
				readyForMatching: { type: Boolean, default: null },
				blockerCodes: [String],
				warningCodes: [String],
				evaluatedAt: Date,
				policyVersion: { type: String, default: 'v1-static' },
			},

			// ═══════════════════════════════════════════════════════════════════
			// PREFERENCES (OPTIONAL - Individual Clients Only)
			// ═══════════════════════════════════════════════════════════════════
			/**
			 * PREFERENCE MANAGEMENT STRATEGY - SaaS Talent Pool Model:
			 * 
			 * ACCOUNT TYPE DIFFERENCES:
			 * 
			 * INDIVIDUAL CLIENTS:
			 * - Profile preferences are OPTIONAL (can be added later via dashboard)
			 * - If set, can be used as DEFAULTS when posting jobs (convenience feature)
			 * - UI can show preferences section for individual clients
			 * - When posting job: Can use profile preferences as defaults OR customize per job
			 * 
			 * ORGANIZATIONS:
			 * - Profile preferences are NOT USED (always ignored)
			 * - Organizations manage multiple clients - each job has unique requirements
			 * - UI should NOT show preferences section for organizations
			 * - When posting job: Must provide unique preferences per job (no defaults)
			 * 
			 * ONBOARDING:
			 * - Preferences are COMPLETELY OPTIONAL for both account types
			 * - Not required during onboarding (one-step minimal onboarding)
			 * - Can be added later via dashboard (individuals only)
			 * 
			 * JOB POSTING:
			 * - All job requirements/preferences are stored in Job model
			 * - Individual clients: Can use profile preferences as defaults (if set)
			 * - Organizations: Must provide unique preferences per job
			 * 
			 * MATCHING:
			 * - Worker matching uses job-specific requirements (Job model)
			 * - Profile preferences are NOT used for matching (only as job defaults)
			 */
			preferences: {

				supportCategories: [

					{

						type: String,

						enum: SUPPORT_CATEGORIES,

					},

				],
				// Optional: Only used by individual clients as job defaults
				// Organizations: Not used (each job has unique requirements)

				serviceRegions: [{ type: String, trim: true }],
				// Optional: Only used by individual clients as job defaults
				// Organizations: Not used (each job has unique requirements)

				specialRequirements: { type: String, trim: true },

				workerPreferences: {

					preferredGender: {

						type: String,

						enum: PREFERRED_WORKER_GENDER,

						default: 'any',

					},

					preferredAgeGroup: {

						type: String,

						enum: ['any', '18-25', '26-40', '41-60', '60+'],

						default: 'any',

					},

					preferredExperienceAreas: [{ type: String, trim: true }],

					notes: { type: String, trim: true },

				},

				availability: [
					{
						_id: false,
						day: { type: String, enum: DAYS, required: true },
						timeSlots: {
							type: [{ type: String, enum: TIME_SLOTS }],
							validate: {
								validator(slots) {
									if (!Array.isArray(slots) || slots.length === 0) return false;
									return new Set(slots).size === slots.length;
								},
								message: 'Each day needs one or more unique time slots',
							},
						},
					},
				],

				// ─── Cultural Preferences ────────────────────────────────────
				// Enhanced structure for better client-worker matching
				// Supports detailed dietary, religious, and lifestyle information
				culturalPreferences: {
					// Dietary Requirements: Structured data for meal planning and food safety
					// Used for matching workers with relevant dietary knowledge/skills
					dietaryRequirements: {
						restrictions: [
							{
								type: String,
								enum: [
									'vegetarian',
									'vegan',
									'halal',
									'kosher',
									'gluten_free',
									'dairy_free',
									'diabetic',
									'low_sodium',
									'no_seafood',
									'allergies',
									'other',
								],
							},
						],
						allergyDetails: { type: String, trim: true }, // Specific allergy information
						notes: { type: String, trim: true }, // Additional dietary notes
					},
					// Religious Considerations: Important for respectful service delivery
					// Helps match workers who understand specific faith requirements
					religiousConsiderations: {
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
						observances: [{ type: String, trim: true }], // e.g., ["Friday prayers", "Ramadan", "Sabbath"]
						genderSensitivity: { type: Boolean, default: false }, // Gender-specific care requirements
						notes: { type: String, trim: true }, // Additional religious considerations
					},
					// Lifestyle Notes: Captures interests, habits, and values
					// Enables better worker-client compatibility and person-centered care
					lifestyleNotes: {
						habits: [{ type: String, trim: true }], // e.g., ["Early riser", "Active lifestyle", "Pet lover"]
						interests: [{ type: String, trim: true }], // e.g., ["Reading", "Gardening", "Music"]
						values: [{ type: String, trim: true }], // e.g., ["Independence", "Family time", "Community"]
						notes: { type: String, trim: true }, // General lifestyle notes
					},
				},

				serviceDelivery: {

					inPerson: { type: Boolean, default: true },

					remote: { type: Boolean, default: false },

					preferredStartDate: { type: Date },

					sessionDurationMins: { type: Number, default: 60 },

				},

			},

			// ─── System & Status Fields ──────────────────────────────

			status: {

				type: String,

				enum: ONBOARDING_STATUS,

				default: 'draft',

			},

			activationDate: { type: Date },

			/**
			 * Progress Step - Simplified to Single Step Onboarding
			 * Step 1: Basic Information (only step required for onboarding)
			 * Preferences and other details can be added later via dashboard
			 */
			progressStep: { type: Number, min: 1, max: 1, default: 1 },

			onboardedBy: { type: String }, // admin ID if created by admin

			// Admin Review & Verification Fields
			verifiedBy: {
				type: mongoose.Schema.Types.ObjectId,
				ref: 'User', // Admin who verified/approved the profile
			},

			verifiedAt: { type: Date }, // Date when profile was verified

			rejectedBy: {
				type: mongoose.Schema.Types.ObjectId,
				ref: 'User', // Admin who rejected the profile
			},

			rejectedAt: { type: Date }, // Date when profile was rejected

			rejectionReason: { type: String, trim: true }, // Reason for rejection

			// ─── Audit Fields ────────────────────────────────────────
			lastModifiedBy: {
				type: mongoose.Schema.Types.ObjectId,
				ref: 'User', // Admin who last modified the profile
			},
			lastModifiedAt: { type: Date }, // Date when profile was last modified

			// ─── Soft Delete ─────────────────────────────────────────
			isDeleted: { type: Boolean, default: false, select: false },
			deletedAt: { type: Date, select: false },
			deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', select: false },

			// ─── Denormalized Search Field (for text index) ──────────
			searchText: { type: String, index: false, select: false },

			// ─── Derived Fields ──────────────────────────────────────

			profileCompleteness: {

				percentage: { type: Number, default: 0, min: 0, max: 100 }, // Capped at 100% maximum
				
				/**
				 * Admin-managed completeness
				 * Admin can set custom percentage for verification requirements
				 * This allows flexibility for different client types/verification levels
				 */
				adminSetPercentage: { type: Number, min: 0, max: 100 }, // Admin-override percentage
				adminSetBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // Admin who set it
				adminSetAt: { type: Date }, // When admin set custom percentage
				adminSetReason: { type: String, trim: true }, // Reason for custom percentage

				completedSteps: {

					basicInformation: { type: Boolean, default: false },

					documents: { type: Boolean, default: false }, // Documents (admin can request)

					subscription: { type: Boolean, default: false }, // Subscription setup

					otherDetails: { type: Boolean, default: false }, // Admin-defined requirements

				},

			},

		},

		{

			timestamps: true,

			toJSON: { virtuals: true },

			toObject: { virtuals: true },

		}

	);

	// ─────────────────────────────────────────────

	// INDEXES

	// ─────────────────────────────────────────────


	clientProfileSchema.index({ accountType: 1 });

	clientProfileSchema.index({ status: 1 });

	clientProfileSchema.index({ 'preferences.supportCategories': 1 });

	clientProfileSchema.index({ 'preferences.serviceRegions': 1 });

	clientProfileSchema.index({ 'preferences.workerPreferences.preferredGender': 1 });

	clientProfileSchema.index({ verifiedBy: 1 });

	clientProfileSchema.index({ rejectedBy: 1 });

	clientProfileSchema.index({ verifiedAt: 1 });

	clientProfileSchema.index({ rejectedAt: 1 });
	clientProfileSchema.index({ lastModifiedBy: 1 });
	clientProfileSchema.index({ lastModifiedAt: -1 });

	// Compound indexes for common query patterns
	clientProfileSchema.index({ status: 1, createdAt: -1 });
	clientProfileSchema.index({ accountType: 1, status: 1 });
	clientProfileSchema.index({ organizationName: 1, status: 1 }); // For search + filter
	clientProfileSchema.index({ isDeleted: 1, status: 1, createdAt: -1 });
	clientProfileSchema.index({ isDeleted: 1, 'profileCompleteness.percentage': 1 });
	clientProfileSchema.index({ isDeleted: 1, status: 1, updatedAt: -1 });

	// Text index over denormalized searchText for scalable search
	clientProfileSchema.index({ searchText: 'text' });

	// Geospatial index for MongoDB 2dsphere queries (for finding nearby support workers)
	// Format: [longitude, latitude] - MongoDB 2dsphere requires this order
	// Usage: db.clientprofiles.find({
	//   "address.coordinates": {
	//     $near: {
	//       $geometry: { type: "Point", coordinates: [longitude, latitude] },
	//       $maxDistance: 50000 // 50km in meters
	//     }
	//   }
	// })
	clientProfileSchema.index({ 'address.coordinates': '2dsphere' });

	// ═══════════════════════════════════════════════════════════════════════════════
	// ENTERPRISE FIELD INDEXES
	// ═══════════════════════════════════════════════════════════════════════════════

	// Change history indexes (for audit queries)
	clientProfileSchema.index({ 'changeHistory.changedAt': -1 });
	clientProfileSchema.index({ 'changeHistory.changedBy': 1 });
	clientProfileSchema.index({ 'changeHistory.field': 1 });

	// Admin notes indexes (for review workflows)
	clientProfileSchema.index({ 'adminNotes.createdAt': -1 });
	clientProfileSchema.index({ 'adminNotes.author': 1 });
	clientProfileSchema.index({ 'adminNotes.isResolved': 1, 'adminNotes.createdAt': -1 });

	// Documents indexes (for verification and expiry tracking)
	clientProfileSchema.index({ 'documents.verified': 1 });
	clientProfileSchema.index({ 'documents.expiresAt': 1 });
	clientProfileSchema.index({ 'documents.type': 1 });
	clientProfileSchema.index({ 'documents.publicId': 1 }); // For Cloudinary asset lookup

	// AI metadata indexes (for ML queries)
	clientProfileSchema.index({ 'aiMetadata.riskScore': 1 });
	clientProfileSchema.index({ 'aiMetadata.matchScore': -1 });
	clientProfileSchema.index({ 'aiMetadata.lastAnalyzedAt': -1 });

	// Subscription indexes (for billing and subscription management)
	clientProfileSchema.index({ 'subscription.planType': 1 });
	clientProfileSchema.index({ 'subscription.status': 1 });
	clientProfileSchema.index({ 'subscription.endDate': 1 });
	clientProfileSchema.index({ 'subscription.renewalDate': 1 });
	clientProfileSchema.index({ 'subscription.status': 1, 'subscription.endDate': 1 }); // For finding expiring subscriptions

	// System flags indexes (for admin dashboard filtering)
	clientProfileSchema.index({ 'flags.needsReverification': 1 });
	clientProfileSchema.index({ 'flags.manualReviewRequired': 1 });
	clientProfileSchema.index({ 'flags.highValueClient': 1 });
	clientProfileSchema.index({ 'flags.onHold': 1 });
	clientProfileSchema.index({ 'flags.flaggedAt': -1 });
	clientProfileSchema.index({
		'readinessSummary.readyForMatching': 1,
		status: 1,
		updatedAt: -1,
	});

	// Locale settings index (for region-based queries)
	clientProfileSchema.index({ 'localeSettings.timezone': 1 });
	clientProfileSchema.index({ 'localeSettings.currency': 1 });

	// ─────────────────────────────────────────────

	// HELPER FUNCTIONS

	// ─────────────────────────────────────────────

	function isBasicInformationComplete(profile) {

		const hasAccountType = Boolean(profile.accountType);

		const hasOrgFieldsIfOrg =

			profile.accountType === 'organization'

				? Boolean(

						profile.organizationName &&

							profile.organizationName.trim() &&

							profile.abn

				)

				: true;

		const hasAddress = Boolean(

			profile.address &&

				profile.address.street &&

				profile.address.suburb &&

				profile.address.state &&

				profile.address.postcode

		);

		return hasAccountType && hasOrgFieldsIfOrg && hasAddress;

	}

	// Note: Preferences completeness check removed
	// Preferences are not used for completeness calculation in talent pool model
	// All job requirements are stored in Job model, not profile preferences

	/**
	 * Calculate profile completeness percentage
	 *
	 * ONE-STEP CLIENT ONBOARDING:
	 * - Basic Information alone = 100% (required from the client)
	 * - Documents / subscription / other details stay tracked as optional flags
	 *   for admin enrichment — they do NOT reduce onboarding % below 100
	 * - Admin may still override via adminSetPercentage
	 */
	function calculateCompleteness(profile) {
		const completedSteps = {
			basicInformation: false,
			documents: false,
			subscription: false,
			otherDetails: false,
		};

		const basicDone = isBasicInformationComplete(profile);
		if (basicDone) {
			completedSteps.basicInformation = true;
		}

		// Optional enrichment flags (not required for onboarding %)
		const hasDocuments = profile.documents && profile.documents.length > 0;
		if (hasDocuments) {
			completedSteps.documents = true;
		}

		const hasSubscription = profile.subscription &&
			profile.subscription.planType !== 'none' &&
			profile.subscription.status === 'active';
		if (hasSubscription) {
			completedSteps.subscription = true;
		}

		const hasOtherDetails = profile.contactPreferences?.preferredMethod ||
			profile.consents?.dataSharing !== undefined;
		if (hasOtherDetails) {
			completedSteps.otherDetails = true;
		}

		// Client onboarding is one required step: basic information.
		const percentage = basicDone ? 100 : 0;

		return { percentage, completedSteps };
	}

	// ─────────────────────────────────────────────

	// HOOKS

	// ─────────────────────────────────────────────

	// Note: Pre-save hook merged into the enhanced version below (see MIDDLEWARE HOOKS section)

	// ─────────────────────────────────────────────

	// METHODS

	// ─────────────────────────────────────────────

	clientProfileSchema.methods.recalculateCompleteness = function () {

		const { percentage, completedSteps } = calculateCompleteness(this);

		this.profileCompleteness.percentage = percentage;

		this.profileCompleteness.completedSteps = completedSteps;

		return this;

	};

	/**
	 * Update profile status with proper tracking
	 * Automatically sets relevant timestamp and admin reference fields
	 * @param {String} newStatus - The new status to set
	 * @param {ObjectId} adminId - The admin performing the action
	 * @param {String} rejectionReason - Optional reason if status is 'rejected'
	 * @returns {ClientProfile} - Returns the updated profile instance
	 */
	clientProfileSchema.methods.updateStatus = function (newStatus, adminId, rejectionReason = null) {
		const validStatuses = ['draft', 'unverified', 'submitted', 'verified', 'rejected', 'active'];
		
		if (!validStatuses.includes(newStatus)) {
			throw new Error(`Invalid status: ${newStatus}. Must be one of ${validStatuses.join(', ')}`);
		}
		// Capture previous status for audit/notifications
		const previousStatus = this.status;

		this.status = newStatus;
		// update audit fields on status changes
		this.lastModifiedBy = adminId;
		this.lastModifiedAt = new Date();

		// Set appropriate tracking fields based on status
		switch (newStatus) {
			case 'verified':
				this.verifiedBy = adminId;
				this.verifiedAt = new Date();
				// Clear rejection fields if previously rejected
				this.rejectedBy = undefined;
				this.rejectedAt = undefined;
				this.rejectionReason = undefined;
				break;

			case 'rejected':
				this.rejectedBy = adminId;
				this.rejectedAt = new Date();
				this.rejectionReason = rejectionReason || 'No reason provided';
				// Clear verification fields if previously verified
				this.verifiedBy = undefined;
				this.verifiedAt = undefined;
				break;

			case 'active':
				// If not already verified, set verification fields
				if (!this.verifiedAt) {
					this.verifiedBy = adminId;
					this.verifiedAt = new Date();
				}
				// Set activation date if not already set
				if (!this.activationDate) {
					this.activationDate = new Date();
				}
				break;

			case 'draft':
			case 'submitted':
				// No additional fields to set for these statuses
				break;

			case 'unverified':
				// Clear verification and rejection fields
				this.verifiedBy = undefined;
				this.verifiedAt = undefined;
				this.rejectedBy = undefined;
				this.rejectedAt = undefined;
				this.rejectionReason = undefined;
				break;
		}

		// Register pending status change for post-save side-effects (audit + notifications)
		try {
			if (typeof this._markPendingStatusChange === 'function') {
				this._markPendingStatusChange(previousStatus, newStatus, adminId, rejectionReason);
			} else {
				this._pendingStatusChange = { from: previousStatus, to: newStatus, adminId, rejectionReason };
			}
		} catch (e) {
			// Do not allow marker failure to block status update
			logger.error('Failed to register pending status change marker:', e);
		}

		return this;
	};
	// Mark pending status change for post-save hooks (audit + notifications)
	clientProfileSchema.methods._markPendingStatusChange = function (from, to, adminId, rejectionReason = null) {
		this._pendingStatusChange = { from, to, adminId, rejectionReason };
	};

	/**
	 * Post-save hook to perform side-effects for status changes:
	 * - Write audit log entry for status transition
	 * - Create client notification (best-effort)
	 *
	 * Uses a lightweight in-memory marker `_pendingStatusChange` set by updateStatus()
	 * to ensure side-effects only run after a successful save.
	 */
	clientProfileSchema.post('save', function (doc) {
		// doc may be a plain object if lean was used; ensure we have the marker
		const pending = doc._pendingStatusChange;
		if (!pending) return;

		// Run asynchronously and do not block the request flow
		(async () => {
			const { from, to, adminId, rejectionReason } = pending;
			try {
				// 1) Audit log (best-effort; failures do not block)
				await clientAuditService.logStatusChange(doc._id, adminId, from, to, rejectionReason);
			} catch (auditErr) {
				logger.error('Failed to write client profile audit log (post-save):', auditErr);
			}

			try {
				// 2) Notification creation (best-effort)
				// Resolve admin display name
				let adminName = 'Admin';
				try {
					const adminUser = await User.findById(adminId).select('firstName lastName').lean();
					if (adminUser) adminName = `${adminUser.firstName || ''} ${adminUser.lastName || ''}`.trim() || adminName;
				} catch (nameErr) {
					logger.debug('Unable to resolve admin user name for notification:', nameErr);
				}

				const recipientId = doc.user;
				await NotificationService.createClientStatusNotification(recipientId, doc._id, to, adminName, rejectionReason || null);
			} catch (notifErr) {
				logger.error('Failed to create client status notification (post-save):', notifErr);
			} finally {
				// Clean up marker
				try { delete doc._pendingStatusChange; } catch (e) { /* no-op */ }
			}
		})();
	});

	/**
	 * Track field-level changes in changeHistory
	 * Automatically records old and new values for audit trail
	 * @param {String} field - Field path (e.g., "preferences.supportCategories")
	 * @param {*} oldValue - Previous value
	 * @param {*} newValue - New value
	 * @param {ObjectId} changedBy - User who made the change
	 * @param {String} reason - Optional reason for change
	 * @param {String} changeType - Type of change: 'create', 'update', 'delete', 'status_change'
	 * @returns {ClientProfile} - Returns the profile instance
	 */
	clientProfileSchema.methods.trackFieldChange = function(field, oldValue, newValue, changedBy, reason = null, changeType = 'update') {
		if (!this.changeHistory) {
			this.changeHistory = [];
		}
		
		// Only track if value actually changed
		if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
			this.changeHistory.push({
				field,
				oldValue,
				newValue,
				changedBy,
				changedAt: new Date(),
				reason,
				changeType,
			});
			
			// Keep only last 100 changes to prevent unbounded growth
			if (this.changeHistory.length > 100) {
				this.changeHistory = this.changeHistory.slice(-100);
			}
		}
		
		return this;
	};

	/**
	 * Add admin note to profile
	 * @param {ObjectId} authorId - Admin who is adding the note
	 * @param {String} note - Note content
	 * @param {String} visibility - 'internal' or 'public'
	 * @returns {ClientProfile} - Returns the profile instance
	 */
	clientProfileSchema.methods.addAdminNote = function(authorId, note, visibility = 'internal') {
		if (!this.adminNotes) {
			this.adminNotes = [];
		}
		
		this.adminNotes.push({
			author: authorId,
			note: note.trim(),
			visibility,
			createdAt: new Date(),
			isResolved: false,
		});
		
		return this;
	};

	/**
	 * Update AI metadata
	 * @param {Object} metadata - AI metadata object
	 * @returns {ClientProfile} - Returns the profile instance
	 */
	clientProfileSchema.methods.updateAIMetadata = function(metadata) {
		if (!this.aiMetadata) {
			this.aiMetadata = {};
		}
		
		this.aiMetadata = {
			...this.aiMetadata,
			...metadata,
			lastAnalyzedAt: new Date(),
		};
		
		return this;
	};

	/**
	 * Set admin-managed completeness percentage
	 * Allows admin to override automatic completeness calculation
	 * Useful for custom verification requirements per client
	 * @param {Number} percentage - Custom completeness percentage (0-100)
	 * @param {ObjectId} adminId - Admin setting the percentage
	 * @param {String} reason - Reason for custom percentage
	 * @returns {ClientProfile} - Returns the profile instance
	 */
	clientProfileSchema.methods.setAdminCompleteness = function(percentage, adminId, reason = null) {
		if (percentage < 0 || percentage > 100) {
			throw new Error('Completeness percentage must be between 0 and 100');
		}
		
		this.profileCompleteness.adminSetPercentage = percentage;
		this.profileCompleteness.adminSetBy = adminId;
		this.profileCompleteness.adminSetAt = new Date();
		this.profileCompleteness.adminSetReason = reason || 'Admin-set custom completeness';
		this.profileCompleteness.percentage = percentage; // Update actual percentage
		
		return this;
	};

	/**
	 * Clear admin-managed completeness percentage
	 * Reverts to automatic calculation
	 * @returns {ClientProfile} - Returns the profile instance
	 */
	clientProfileSchema.methods.clearAdminCompleteness = function() {
		this.profileCompleteness.adminSetPercentage = undefined;
		this.profileCompleteness.adminSetBy = undefined;
		this.profileCompleteness.adminSetAt = undefined;
		this.profileCompleteness.adminSetReason = undefined;
		// Recalculate completeness
		const { percentage } = calculateCompleteness(this);
		this.profileCompleteness.percentage = percentage;
		
		return this;
	};

	/**
	 * Set system flag
	 * Validates flag name and sets flag with proper metadata tracking
	 * @param {String} flagName - Flag name (e.g., 'needsReverification', 'highValueClient')
	 * @param {Boolean} value - Flag value (default: true)
	 * @param {ObjectId} flaggedBy - User setting the flag (admin or system)
	 * @param {String} reason - Optional reason for flagging
	 * @returns {ClientProfile} - Returns the profile instance
	 * @throws {Error} If flagName is invalid
	 */
	clientProfileSchema.methods.setFlag = function(flagName, value = true, flaggedBy = null, reason = null) {
		if (!this.flags) {
			this.flags = {};
		}
		
		// Validate flag name - must be a valid flag field
		const validFlags = [
			'needsReverification',
			'duplicateDetected',
			'manualReviewRequired',
			'highValueClient',
			'prioritySupport',
			'onHold'
		];
		
		if (!validFlags.includes(flagName)) {
			throw new Error(`Invalid flag: ${flagName}. Must be one of: ${validFlags.join(', ')}`);
		}
		
		// Set the flag value
		this.flags[flagName] = value;
		
		// Update flag metadata when setting a flag to true
		if (value && flaggedBy) {
			this.flags.flaggedBy = flaggedBy;
			this.flags.flaggedAt = new Date();
			if (reason) {
				this.flags.flaggedReason = reason;
			}
		} else if (!value) {
			// When unsetting a flag, check if any flags are still active
			const hasActiveFlags = validFlags.some(flag => 
				flag !== flagName && this.flags[flag] === true
			);
			
			// Clear flag metadata only if no other flags are active
			if (!hasActiveFlags) {
				this.flags.flaggedBy = undefined;
				this.flags.flaggedAt = undefined;
				this.flags.flaggedReason = undefined;
			}
		}
		
		return this;
	};

	// ═══════════════════════════════════════════════════════════════════════════════
	// VIRTUALS (Computed Properties)
	// ═══════════════════════════════════════════════════════════════════════════════

	/**
	 * Check if profile belongs to an organization
	 * Used for conditional logic and access control
	 */
	clientProfileSchema.virtual('isOrganization').get(function() {
		return ['organization', 'government', 'nonprofit', 'agency'].includes(this.accountType);
	});

	/**
	 * Check if profile is individual
	 * Opposite of isOrganization for cleaner conditionals
	 */
	clientProfileSchema.virtual('isIndividual').get(function() {
		return this.accountType === 'individual';
	});

	/**
	 * Check if profile is fully verified and complete
	 * Used to determine if client can post jobs and access full features
	 */
	clientProfileSchema.virtual('isFullyVerified').get(function() {
		return (
			['verified', 'active'].includes(this.status) &&
			this.profileCompleteness?.percentage === 100
		);
	});

	/**
	 * Check if profile can be edited by user
	 * Editable states: draft, unverified, rejected
	 * View-only states: submitted, verified, active
	 */
	clientProfileSchema.virtual('isEditable').get(function() {
		return ['draft', 'unverified', 'rejected'].includes(this.status);
	});

	/**
	 * Check if profile needs admin review
	 * Submitted but not yet reviewed
	 */
	clientProfileSchema.virtual('needsReview').get(function() {
		return this.status === 'submitted' && !this.verifiedAt && !this.rejectedAt;
	});

	/**
	 * Get human-readable status label
	 * For UI display
	 */
	clientProfileSchema.virtual('statusLabel').get(function() {
		const labels = {
			draft: 'Draft (In Progress)',
			unverified: 'Unverified',
			submitted: 'Pending Review',
			verified: 'Verified',
			rejected: 'Rejected',
			active: 'Active',
		};
		return labels[this.status] || this.status;
	});

	/**
	 * Count organization members
	 * For organization accounts only
	 */
	clientProfileSchema.virtual('organizationMemberCount').get(function() {
		if (!this.isOrganization) return 0;
		return (this.organizationMembers || []).filter(
			member => member.status === 'active'
		).length;
	});

	/**
	 * Get pending document count
	 * Documents that need admin verification
	 */
	clientProfileSchema.virtual('pendingDocumentsCount').get(function() {
		return (this.documents || []).filter(doc => !doc.verified).length;
	});

	/**
	 * Get expired documents count
	 * Documents past their expiration date
	 */
	clientProfileSchema.virtual('expiredDocumentsCount').get(function() {
		const now = new Date();
		return (this.documents || []).filter(
			doc => doc.expiresAt && doc.expiresAt < now
		).length;
	});

	/**
	 * Get unresolved admin notes count
	 * Notes that require action or follow-up
	 */
	clientProfileSchema.virtual('unresolvedNotesCount').get(function() {
		return (this.adminNotes || []).filter(
			note => !note.isResolved
		).length;
	});

	/**
	 * Get recent changes count (last 30 days)
	 * For change history dashboard
	 */
	clientProfileSchema.virtual('recentChangesCount').get(function() {
		const thirtyDaysAgo = new Date();
		thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
		return (this.changeHistory || []).filter(
			change => change.changedAt >= thirtyDaysAgo
		).length;
	});

	/**
	 * Check if subscription is active
	 * Returns true if subscription status is 'active' and not expired
	 */
	clientProfileSchema.virtual('hasActiveSubscription').get(function() {
		if (!this.subscription) return false;
		if (this.subscription.status !== 'active') return false;
		if (this.subscription.endDate && this.subscription.endDate < new Date()) {
			return false; // Expired
		}
		return true;
	});

	/**
	 * Check if subscription is pay-per-job
	 * Returns true if plan type is 'pay_per_job'
	 */
	clientProfileSchema.virtual('isPayPerJob').get(function() {
		return this.subscription?.planType === 'pay_per_job';
	});

	/**
	 * Check if profile has any active flags
	 * Returns true if any flag is set to true
	 */
	clientProfileSchema.virtual('hasActiveFlags').get(function() {
		if (!this.flags) return false;
		return (
			this.flags.needsReverification ||
			this.flags.duplicateDetected ||
			this.flags.manualReviewRequired ||
			this.flags.highValueClient ||
			this.flags.prioritySupport ||
			this.flags.onHold
		);
	});

	/**
	 * Check if profile is verified
	 * Returns true if status is 'verified' or 'active'
	 */
	clientProfileSchema.virtual('isVerified').get(function() {
		return this.status === 'verified' || this.status === 'active';
	});

	/**
	 * Check if profile is active
	 * Returns true if status is 'active' and not deleted
	 */
	clientProfileSchema.virtual('isActive').get(function() {
		return this.status === 'active' && !this.isDeleted;
	});

	/**
	 * Check if profile requires preferences at profile level
	 * PREFERENCES ARE OPTIONAL for all account types
	 * Only individual clients can use preferences (as job defaults)
	 */
	clientProfileSchema.virtual('requiresProfilePreferences').get(function() {
		return false; // Preferences are optional for all account types
	});

	/**
	 * Check if profile can use profile preferences as job defaults
	 * 
	 * INDIVIDUAL CLIENTS: Can use preferences as defaults when posting jobs
	 * ORGANIZATIONS: Cannot use preferences (each job has unique requirements)
	 * 
	 * @returns {Boolean} True if individual client with preferences set
	 */
	clientProfileSchema.virtual('canUseProfilePreferencesAsDefaults').get(function() {
		// Only individual clients can use profile preferences
		if (this.accountType !== 'individual') {
			return false; // Organizations don't use profile preferences
		}
		
		// Check if preferences are set
		return Boolean(
			this.preferences?.supportCategories?.length > 0 ||
			this.preferences?.serviceRegions?.length > 0
		);
	});

	/**
	 * Check if preferences section should be shown in UI
	 * 
	 * INDIVIDUAL CLIENTS: Show preferences section (optional to fill)
	 * ORGANIZATIONS: Hide preferences section (not applicable)
	 * 
	 * @returns {Boolean} True if UI should show preferences section
	 */
	clientProfileSchema.virtual('shouldShowPreferencesInUI').get(function() {
		return this.accountType === 'individual';
	});

	/**
	 * Get profile preferences formatted for job defaults
	 * Returns null for organizations or if preferences not set
	 * 
	 * @returns {Object|null} Preferences object ready for job defaults, or null
	 */
	clientProfileSchema.virtual('jobDefaultsFromPreferences').get(function() {
		// Organizations don't use profile preferences
		if (this.accountType !== 'individual') {
		return null;
		}
		
		// Check if preferences are set
		if (!this.preferences || 
		    (!this.preferences.supportCategories?.length && !this.preferences.serviceRegions?.length)) {
			return null;
		}
		
		// Return formatted preferences for job defaults
		return {
			supportCategories: this.preferences.supportCategories || [],
			serviceRegions: this.preferences.serviceRegions || [],
			specialRequirements: this.preferences.specialRequirements,
			workerPreferences: this.preferences.workerPreferences || {
				preferredGender: 'any',
				preferredAgeGroup: 'any'
			},
			availability: this.preferences.availability || [],
			culturalPreferences: this.preferences.culturalPreferences || {},
			serviceDelivery: this.preferences.serviceDelivery || {
				inPerson: true,
				remote: false,
				sessionDurationMins: 60
			}
		};
	});

	/**
	 * Get subscription renewal date
	 * Returns next renewal date or null if not applicable
	 */
	clientProfileSchema.virtual('nextRenewalDate').get(function() {
		if (!this.subscription?.renewalDate) return null;
		return this.subscription.renewalDate;
	});

	// ═══════════════════════════════════════════════════════════════════════════════
	// MIDDLEWARE HOOKS
	// ═══════════════════════════════════════════════════════════════════════════════

	/**
	 * Pre-save middleware: Update search text, calculate derived fields, and handle auto-submission
	 * - Denormalizes searchable fields for efficient querying
	 * - Calculates profile completeness percentage (or uses admin-set percentage)
	 * - Auto-submits profile when basic info is complete (draft → submitted)
	 * - Sets activation date when status becomes active
	 * - Handles admin-managed completeness override
	 */
	clientProfileSchema.pre('save', function(next) {
		try {
			// PRODUCTION-READY: Remove preferences for organizations
			// Organizations define preferences per job, not at profile level
			// This ensures data consistency and prevents confusion
			if (this.accountType === 'organization' && this.preferences) {
				// Clear all preferences for organizations
				this.preferences = undefined;
				logger.info(`Cleared preferences for organization profile ${this._id}`, {
					profileId: this._id,
					accountType: this.accountType,
				});
			}

			// Calculate profile completeness
			const { percentage, completedSteps } = calculateCompleteness(this);
			this.profileCompleteness.completedSteps = completedSteps;
			
			// Check if admin has set custom completeness percentage
			// If admin has set a custom percentage, use it instead of calculated
			// Otherwise, use the calculated percentage
			if (this.profileCompleteness?.adminSetPercentage !== undefined && 
			    this.profileCompleteness?.adminSetPercentage !== null) {
				// Admin override exists - use admin-set percentage
				this.profileCompleteness.percentage = this.profileCompleteness.adminSetPercentage;
			} else {
				// No admin override - use calculated percentage
				this.profileCompleteness.percentage = percentage;
			}

			// Build search text from relevant fields for full-text search
			// Only include preferences for individual clients (organizations don't have preferences)
			const searchParts = [
				this.organizationName,
				this.abn,
				this.ndisNumber,
				this.address?.suburb,
				this.address?.state,
				this.address?.postcode,
				// Only include preferences for individual clients
				...(this.accountType === 'individual' && this.preferences?.serviceRegions ? this.preferences.serviceRegions : []),
				...(this.accountType === 'individual' && this.preferences?.supportCategories ? this.preferences.supportCategories : []),
			].filter(Boolean);

			this.searchText = searchParts.join(' ').toLowerCase();
			
			// Auto-submit when basic information is complete (one-step onboarding = 100%)
			if (this.isModified('profileCompleteness') && this.status === 'draft') {
				if (completedSteps.basicInformation) {
					this.status = 'submitted';
					logger.info(`Client profile ${this._id} auto-submitted after completing basic information (one-step onboarding).`, {
						profileId: this._id,
						onboardingComplete: true,
						profileCompleteness: percentage,
						userId: this.user,
						accountType: this.accountType,
						completedSteps,
					});
				}
			}

			// Set activation date when status becomes active
			if (this.status === 'active' && !this.activationDate) {
				this.activationDate = new Date();
			}

			// Update lastModifiedAt on any save
			this.lastModifiedAt = new Date();
			
			next();
		} catch (error) {
			logger.error('Error in client profile pre-save middleware', {
				error: error.message,
				profileId: this._id,
				stack: error.stack,
			});
			next(error);
		}
	});

	/**
	 * Post-save middleware: Log important profile changes
	 * Integrates with audit logging system for compliance tracking
	 */
	clientProfileSchema.post('save', function(doc) {
		try {
			// Log profile state in system logger
			logger.debug('Client profile saved', {
				profileId: doc._id,
				userId: doc.user,
				status: doc.status,
				completeness: doc.profileCompleteness?.percentage || 0,
				accountType: doc.accountType,
			});
		} catch (error) {
			// Don't throw - logging shouldn't break save operation
			logger.error('Error in client profile post-save middleware', {
				error: error.message,
				profileId: doc._id,
			});
		}
	});

	/**
	 * Pre-find middleware: Exclude soft-deleted profiles by default
	 * Automatically filters out deleted profiles from queries unless explicitly requested
	 * 
	 * Usage:
	 * - Default: All queries exclude deleted profiles
	 * - To include deleted: .find({ isDeleted: true })
	 * - To query only deleted: .find({ isDeleted: true }).select('+isDeleted')
	 * - To query all (including deleted): .find({}).select('+isDeleted')
	 */
	function excludeDeletedMiddleware(next) {
		const query = this.getQuery();
		
		// Only exclude if isDeleted is not explicitly set in the query
		// This allows queries like .find({ isDeleted: true }) to work
		if (!('isDeleted' in query)) {
			this.where({ isDeleted: false });
		}
		
		next();
	}

	// Apply to all find operations
	clientProfileSchema.pre('find', excludeDeletedMiddleware);
	clientProfileSchema.pre('findOne', excludeDeletedMiddleware);
	clientProfileSchema.pre('findOneAndUpdate', excludeDeletedMiddleware);
	clientProfileSchema.pre('count', excludeDeletedMiddleware);
	clientProfileSchema.pre('countDocuments', excludeDeletedMiddleware);

	/**
	 * Pre-remove middleware: Prevent hard deletes
	 * Enforce soft delete policy for data retention and compliance
	 */
	clientProfileSchema.pre('remove', function(next) {
		logger.warn('Attempted hard delete of client profile - use soft delete instead', {
			profileId: this._id,
			user: this.user,
		});
		
		const error = new Error(
			'Hard delete not allowed. Use softDelete method or set isDeleted flag.'
		);
		next(error);
	});

	// ═══════════════════════════════════════════════════════════════════════════════
	// STATIC METHODS
	// ═══════════════════════════════════════════════════════════════════════════════

	/**
	 * Soft delete a client profile
	 * Marks profile as deleted without removing from database
	 * Integrates with audit logging for compliance
	 * 
	 * @param {ObjectId|String} clientId - Client profile ID
	 * @param {ObjectId|String} userId - User performing the deletion
	 * @returns {Promise<ClientProfile>} Soft-deleted profile
	 */
	clientProfileSchema.statics.softDelete = async function (clientId, userId) {
		const profile = await this.findById(clientId).select('+isDeleted +deletedAt +deletedBy');
		
		if (!profile) {
			throw new Error('Client profile not found.');
		}
		
		if (profile.isDeleted) {
			logger.warn(`Attempted to soft-delete already deleted profile ${clientId}`);
			return profile;
		}
		
		profile.isDeleted = true;
		profile.deletedAt = new Date();
		profile.deletedBy = userId;
		profile.lastModifiedBy = userId;
		profile.lastModifiedAt = new Date();
		
		await profile.save();
		
		logger.warn(`Client profile ${clientId} soft-deleted by user ${userId}`, {
			profileId: clientId,
			deletedBy: userId,
			deletedAt: profile.deletedAt,
		});
		
		return profile;
	};

	/**
	 * Restore a soft-deleted client profile
	 * Reverses soft delete operation
	 * 
	 * @param {ObjectId|String} clientId - Client profile ID
	 * @returns {Promise<ClientProfile>} Restored profile
	 */
	clientProfileSchema.statics.restore = async function (clientId) {
		const profile = await this.findById(clientId).select('+isDeleted +deletedAt +deletedBy');
		
		if (!profile) {
			throw new Error('Client profile not found.');
		}
		
		if (!profile.isDeleted) {
			logger.warn(`Attempted to restore non-deleted profile ${clientId}`);
			return profile;
		}
		
		profile.isDeleted = false;
		profile.deletedAt = undefined;
		profile.deletedBy = undefined;
		profile.lastModifiedAt = new Date();
		
		await profile.save();
		
		logger.info(`Client profile ${clientId} restored successfully.`, {
			profileId: clientId,
			restoredAt: new Date(),
		});
		
		return profile;
	};

	// ═══════════════════════════════════════════════════════════════════════════════
	// INSTANCE METHODS (Additional)
	// ═══════════════════════════════════════════════════════════════════════════════

	/**
	 * Record field change in changeHistory and update audit fields
	 * Convenience method that combines change tracking with save
	 * 
	 * @param {String} field - Field path (e.g., "preferences.supportCategories")
	 * @param {*} oldValue - Previous value
	 * @param {*} newValue - New value
	 * @param {ObjectId|String} userId - User making the change
	 * @param {String} reason - Optional reason for change
	 * @returns {Promise<ClientProfile>} Saved profile instance
	 */
	clientProfileSchema.methods.recordChange = async function (field, oldValue, newValue, userId, reason = '') {
		// Use trackFieldChange method to add to changeHistory
		this.trackFieldChange(field, oldValue, newValue, userId, reason, 'update');
		
		// Update audit fields
		this.lastModifiedBy = userId;
		this.lastModifiedAt = new Date();
		
		await this.save();
		
		logger.info(`Change recorded on ${field} for client ${this._id} by user ${userId}`, {
			profileId: this._id,
			field,
			userId,
			reason: reason || 'No reason provided',
		});			
		
		return this;
	};

	// ═══════════════════════════════════════════════════════════════════════════════
	// EXPORT MODEL & CONSTANTS
	// ═══════════════════════════════════════════════════════════════════════════════

	const ClientProfile = mongoose.model('ClientProfile', clientProfileSchema);

	// ═══════════════════════════════════════════════════════════════════════════════
	// EXPORTS
	// ═══════════════════════════════════════════════════════════════════════════════

	// Export model as default (backward compatible with existing imports)
	module.exports = ClientProfile;

	// Also export as named export for ES6-style imports
	module.exports.ClientProfile = ClientProfile;

	// Export all enums and constants for use in validators and controllers
	module.exports.ACCOUNT_TYPES = ACCOUNT_TYPES;
	module.exports.ONBOARDING_STATUS = ONBOARDING_STATUS;
	module.exports.SUPPORT_CATEGORIES = SUPPORT_CATEGORIES;
	module.exports.PREFERRED_WORKER_GENDER = PREFERRED_WORKER_GENDER;
	module.exports.DAYS = DAYS;
	module.exports.TIME_SLOTS = TIME_SLOTS;
	module.exports.DIETARY_RESTRICTIONS = DIETARY_RESTRICTIONS;
	module.exports.COMMUNICATION_METHODS = COMMUNICATION_METHODS;
	module.exports.DOCUMENT_TYPES = DOCUMENT_TYPES;
	module.exports.FUNDING_TYPES = FUNDING_TYPES;
	module.exports.PAYMENT_METHODS = PAYMENT_METHODS;
