/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * BASIC INFORMATION SCHEMA (Step 1 - Onboarding)
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Validates Step 1 of client onboarding: Basic Information
 * Required fields: accountType, address
 * Optional fields: ndisNumber, emergencyContact
 * Organization-specific: organizationName, abn (required if accountType === 'organization')
 * 
 * @module validators/clientProfileSchemas/basicInformationSchema
 */

const { z } = require('zod');
const { ACCOUNT_TYPES } = require('./constants');
const { addressSchema, emergencyContactSchema } = require('./sharedSchemas');

/**
 * Basic Information Schema (Step 1)
 * Used for initial client onboarding
 */
const basicInformationSchema = z
	.object({
		accountType: z.enum(ACCOUNT_TYPES, {
			errorMap: () => ({ message: 'Account type must be individual or organization' }),
		}),
		organizationName: z.string().min(1).trim().optional(),
		abn: z.string().min(1).trim().optional(),
		ndisNumber: z.string().trim().optional(),
		address: addressSchema,
		emergencyContact: emergencyContactSchema,
	})
	.superRefine((data, ctx) => {
		// Organization accounts require organizationName and abn
		if (data.accountType === 'organization') {
			if (!data.organizationName || data.organizationName.trim() === '') {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ['organizationName'],
					message: 'Organization name is required for organization accounts',
				});
			}
			if (!data.abn || data.abn.trim() === '') {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ['abn'],
					message: 'ABN is required for organization accounts',
				});
			}
		}
	});

/**
 * Partial update schema for basic information
 * Allows updating individual fields without requiring all fields
 */
const basicInformationUpdateSchema = z
	.object({
		accountType: z.enum(ACCOUNT_TYPES).optional(),
		organizationName: z.string().min(1).trim().optional(),
		abn: z.string().min(1).trim().optional(),
		ndisNumber: z.string().trim().optional(),
		address: addressSchema.partial().optional(),
		emergencyContact: emergencyContactSchema,
	})
	.superRefine((data, ctx) => {
		// If accountType is being changed to organization, require org fields
		if (data.accountType === 'organization') {
			if (data.organizationName !== undefined && (!data.organizationName || data.organizationName.trim() === '')) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ['organizationName'],
					message: 'Organization name is required for organization accounts',
				});
			}
			if (data.abn !== undefined && (!data.abn || data.abn.trim() === '')) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ['abn'],
					message: 'ABN is required for organization accounts',
				});
			}
		}
	});

module.exports = {
	basicInformationSchema,
	basicInformationUpdateSchema,
};

