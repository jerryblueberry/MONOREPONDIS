/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * PREFERENCES SCHEMA (Step 2 - Onboarding)
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Validates Step 2 of client onboarding: Preferences & Care Requirements
 * Required fields: supportCategories, serviceRegions
 * Optional fields: workerPreferences, availability, culturalPreferences, serviceDelivery
 * 
 * @module validators/clientProfileSchemas/preferencesSchema
 */

const { z } = require('zod');
const {
	SUPPORT_CATEGORIES,
	PREFERRED_WORKER_GENDER,
	PREFERRED_AGE_GROUP,
	DAYS,
	TIME_SLOTS,
	DIETARY_RESTRICTIONS,
} = require('./constants');
const { optionalDateSchema } = require('./sharedSchemas');
const { normalizeAvailability } = require('./normalizeAvailability');

/**
 * Worker preferences schema
 */
const workerPreferencesSchema = z
	.object({
		preferredGender: z.enum(PREFERRED_WORKER_GENDER).optional(),
		preferredAgeGroup: z.enum(PREFERRED_AGE_GROUP).optional(),
		preferredExperienceAreas: z.array(z.string().min(1)).optional(),
		notes: z.string().trim().optional(),
	})
	.optional();

/**
 * Availability schema — multi slot per day, normalized (unique day, ordered slots).
 */
const availabilitySchema = z.preprocess(
	normalizeAvailability,
	z
		.array(
			z.object({
				day: z.enum(DAYS),
				timeSlots: z.array(z.enum(TIME_SLOTS)).min(1),
			}),
		)
		.optional(),
);

/**
 * Dietary requirements schema
 */
const dietaryRequirementsSchema = z
	.object({
		restrictions: z.array(z.enum(DIETARY_RESTRICTIONS)).optional(),
		allergyDetails: z.string().trim().optional(),
		notes: z.string().trim().optional(),
	})
	.optional();

/**
 * Coerce faith from array or legacy comma-separated string.
 */
const stringListFromLegacy = z.preprocess((value) => {
	if (value == null || value === '') return undefined;
	if (Array.isArray(value)) {
		return value
			.flatMap((item) => String(item).split(','))
			.map((item) => item.trim())
			.filter(Boolean);
	}
	if (typeof value === 'string') {
		return value
			.split(',')
			.map((item) => item.trim())
			.filter(Boolean);
	}
	return value;
}, z.array(z.string().trim()).optional());

/**
 * Religious considerations schema
 */
const religiousConsiderationsSchema = z
	.object({
		faith: stringListFromLegacy,
		observances: z.array(z.string().trim()).optional(),
		genderSensitivity: z.boolean().optional(),
		notes: z.string().trim().optional(),
	})
	.optional();

/**
 * Lifestyle notes schema
 */
const lifestyleNotesSchema = z
	.object({
		habits: z.array(z.string().trim()).optional(),
		interests: z.array(z.string().trim()).optional(),
		values: z.array(z.string().trim()).optional(),
		notes: z.string().trim().optional(),
	})
	.optional();

/**
 * Cultural preferences schema
 */
const culturalPreferencesSchema = z
	.object({
		dietaryRequirements: dietaryRequirementsSchema,
		religiousConsiderations: religiousConsiderationsSchema,
		lifestyleNotes: lifestyleNotesSchema,
	})
	.optional();

/**
 * Service delivery schema
 */
const serviceDeliverySchema = z
	.object({
		inPerson: z.boolean().optional(),
		remote: z.boolean().optional(),
		preferredStartDate: optionalDateSchema,
		sessionDurationMins: z.number().int().positive().optional(),
	})
	.optional();

/**
 * Full preferences schema (Step 2 - Onboarding)
 * Requires supportCategories and serviceRegions for completion
 */
const preferencesSchema = z.object({
	preferences: z.object({
		supportCategories: z.array(z.enum(SUPPORT_CATEGORIES)).min(1, {
			message: 'At least one support category is required',
		}),
		serviceRegions: z.array(z.string().min(1)).min(1, {
			message: 'At least one service region is required',
		}),
		specialRequirements: z.string().trim().optional(),
		workerPreferences: workerPreferencesSchema,
		availability: availabilitySchema,
		culturalPreferences: culturalPreferencesSchema,
		serviceDelivery: serviceDeliverySchema,
	}),
});

/**
 * Partial preferences update schema
 * Allows updating individual preference fields
 */
const preferencesUpdateSchema = z.object({
	preferences: z
		.object({
			supportCategories: z.array(z.enum(SUPPORT_CATEGORIES)).optional(),
			serviceRegions: z.array(z.string().min(1)).optional(),
			specialRequirements: z.string().trim().optional(),
			workerPreferences: workerPreferencesSchema,
			availability: availabilitySchema,
			culturalPreferences: culturalPreferencesSchema,
			serviceDelivery: serviceDeliverySchema,
		})
		.partial(),
});

/**
 * Individual preference field update schemas
 * For granular updates (e.g., update only workerPreferences)
 */
const workerPreferencesUpdateSchema = z.object({
	workerPreferences: workerPreferencesSchema,
});

const availabilityUpdateSchema = z.object({
	availability: availabilitySchema,
});

const culturalPreferencesUpdateSchema = z.object({
	culturalPreferences: culturalPreferencesSchema,
});

const serviceDeliveryUpdateSchema = z.object({
	serviceDelivery: serviceDeliverySchema,
});

module.exports = {
	preferencesSchema,
	preferencesUpdateSchema,
	workerPreferencesUpdateSchema,
	availabilityUpdateSchema,
	culturalPreferencesUpdateSchema,
	serviceDeliveryUpdateSchema,
	// Export sub-schemas for reuse
	workerPreferencesSchema,
	availabilitySchema,
	culturalPreferencesSchema,
	serviceDeliverySchema,
	normalizeAvailability,
};

