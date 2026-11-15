/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * ENTERPRISE FIELDS SCHEMA
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Validates enterprise-level fields:
 * - Contact preferences
 * - Billing preferences
 * - Engagement metrics
 * - Consents
 * - Locale settings
 * - Care plan summary
 * - AI metadata
 * 
 * @module validators/clientProfileSchemas/enterpriseFieldsSchema
 */

const { z } = require('zod');
const {
	COMMUNICATION_METHODS,
	FUNDING_TYPES,
	PAYMENT_METHODS,
} = require('./constants');
const { addressSchema, optionalDateSchema } = require('./sharedSchemas');

/**
 * Contact preferences schema
 */
const contactPreferencesSchema = z
	.object({
		preferredMethod: z.enum(COMMUNICATION_METHODS).optional(),
		preferredLanguage: z.string().trim().optional(),
		accessibilityNeeds: z.array(z.string().trim()).optional(),
		communicationNotes: z.string().trim().optional(),
	})
	.optional();

/**
 * Billing preferences schema
 */
const billingPreferencesSchema = z
	.object({
		fundingType: z.enum(FUNDING_TYPES).optional(),
		paymentMethod: z.enum(PAYMENT_METHODS).optional(),
		invoiceEmail: z.string().email('Invalid email format').trim().optional(),
		billingAddress: addressSchema.partial().optional(),
		notes: z.string().trim().optional(),
	})
	.optional();

/**
 * Engagement metrics schema (read-only, system-managed)
 */
const engagementMetricsSchema = z
	.object({
		lastLogin: optionalDateSchema,
		totalLogins: z.number().int().min(0).optional(),
		jobsPosted: z.number().int().min(0).optional(),
		jobsActive: z.number().int().min(0).optional(),
		workersContacted: z.number().int().min(0).optional(),
		messagesExchanged: z.number().int().min(0).optional(),
		lastJobPostedAt: optionalDateSchema,
		lastWorkerContactedAt: optionalDateSchema,
		profileViewCount: z.number().int().min(0).optional(),
		averageResponseTime: z.number().int().min(0).optional(), // In minutes
	})
	.optional();

/**
 * Consents schema
 */
const consentsSchema = z
	.object({
		dataSharing: z.boolean().optional(),
		thirdPartyAccess: z.boolean().optional(),
		marketingEmails: z.boolean().optional(),
		analyticsTracking: z.boolean().optional(),
		consentVersion: z.string().trim().optional(),
		lastUpdated: optionalDateSchema,
	})
	.optional();

/**
 * Locale settings schema
 */
const localeSettingsSchema = z
	.object({
		timezone: z.string().trim().optional(), // IANA timezone
		currency: z.string().length(3).uppercase().optional(), // ISO 4217
		locale: z.string().trim().optional(), // BCP 47
		dateFormat: z.string().trim().optional(),
	})
	.optional();

const timeHmSchema = z
	.string()
	.trim()
	.regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm (24-hour)');

/**
 * Notification preferences (channel/event toggles + quiet hours)
 */
const notificationPreferencesSchema = z
	.object({
		email: z
			.object({
				sessionReminders: z.boolean().optional(),
				timesheetUpdates: z.boolean().optional(),
				progressNoteUpdates: z.boolean().optional(),
				matchingAlerts: z.boolean().optional(),
				documentAlerts: z.boolean().optional(),
				billingAlerts: z.boolean().optional(),
				marketing: z.boolean().optional(),
			})
			.optional(),
		sms: z
			.object({
				sessionReminders: z.boolean().optional(),
				urgentAlerts: z.boolean().optional(),
			})
			.optional(),
		inApp: z
			.object({
				enabled: z.boolean().optional(),
			})
			.optional(),
		quietHours: z
			.object({
				enabled: z.boolean().optional(),
				start: timeHmSchema.optional(),
				end: timeHmSchema.optional(),
			})
			.optional(),
		updatedAt: optionalDateSchema,
	})
	.optional();

/**
 * Care plan summary schema
 */
const carePlanSummarySchema = z
	.object({
		planStartDate: optionalDateSchema,
		planEndDate: optionalDateSchema,
		totalBudget: z.number().min(0).optional(),
		usedBudget: z.number().min(0).optional(),
		goals: z.array(z.string().trim()).optional(),
		notes: z.string().trim().optional(),
		lastUpdated: optionalDateSchema,
	})
	.optional()
	.refine(
		(data) => {
			// If planEndDate is provided, planStartDate should be before it
			if (data?.planStartDate && data?.planEndDate) {
				return data.planStartDate <= data.planEndDate;
			}
			return true;
		},
		{
			message: 'Plan end date must be after plan start date',
			path: ['planEndDate'],
		}
	)
	.refine(
		(data) => {
			// If usedBudget is provided, it should not exceed totalBudget
			if (data?.totalBudget !== undefined && data?.usedBudget !== undefined) {
				return data.usedBudget <= data.totalBudget;
			}
			return true;
		},
		{
			message: 'Used budget cannot exceed total budget',
			path: ['usedBudget'],
		}
	);

/**
 * AI metadata schema
 */
const aiMetadataSchema = z
	.object({
		riskScore: z.number().min(0).max(1).optional(),
		matchScore: z.number().min(0).max(1).optional(),
		lastAnalyzedAt: optionalDateSchema,
		modelVersion: z.string().trim().optional(),
		recommendations: z.array(z.string().trim()).optional(),
		insights: z.record(z.any()).optional(), // JSON object
	})
	.optional();

/**
 * Full enterprise fields update schema
 */
const enterpriseFieldsUpdateSchema = z.object({
	contactPreferences: contactPreferencesSchema,
	billingPreferences: billingPreferencesSchema,
	engagementMetrics: engagementMetricsSchema,
	consents: consentsSchema,
	localeSettings: localeSettingsSchema,
	notificationPreferences: notificationPreferencesSchema,
	carePlanSummary: carePlanSummarySchema,
	aiMetadata: aiMetadataSchema,
});

/**
 * Individual field update schemas (for granular updates)
 */
const contactPreferencesUpdateSchema = z.object({
	contactPreferences: contactPreferencesSchema,
});

const billingPreferencesUpdateSchema = z.object({
	billingPreferences: billingPreferencesSchema,
});

const consentsUpdateSchema = z.object({
	consents: consentsSchema,
});

const localeSettingsUpdateSchema = z.object({
	localeSettings: localeSettingsSchema,
});

const notificationPreferencesUpdateSchema = z.object({
	notificationPreferences: notificationPreferencesSchema,
});

const carePlanSummaryUpdateSchema = z.object({
	carePlanSummary: carePlanSummarySchema,
});

const aiMetadataUpdateSchema = z.object({
	aiMetadata: aiMetadataSchema,
});

module.exports = {
	contactPreferencesSchema,
	billingPreferencesSchema,
	engagementMetricsSchema,
	consentsSchema,
	localeSettingsSchema,
	notificationPreferencesSchema,
	carePlanSummarySchema,
	aiMetadataSchema,
	enterpriseFieldsUpdateSchema,
	contactPreferencesUpdateSchema,
	billingPreferencesUpdateSchema,
	consentsUpdateSchema,
	localeSettingsUpdateSchema,
	notificationPreferencesUpdateSchema,
	carePlanSummaryUpdateSchema,
	aiMetadataUpdateSchema,
};

