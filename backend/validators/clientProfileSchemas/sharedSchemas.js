/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SHARED VALIDATION SCHEMAS
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Reusable validation schemas used across multiple client profile schemas
 * 
 * @module validators/clientProfileSchemas/sharedSchemas
 */

const { z } = require('zod');

/**
 * Address schema
 * Used in basic information and billing preferences
 */
const addressSchema = z.object({
	street: z.string().min(1, 'Street address is required').trim(),
	suburb: z.string().min(1, 'Suburb is required').trim(),
	state: z
		.string()
		.min(1, 'State is required')
		.max(50, 'State/Province name is too long (maximum 50 characters)')
		.refine(
			(val) => val.trim().length > 0,
			{ message: 'State/Province cannot be empty' }
		)
		.trim(),
	postcode: z
		.string()
		.min(1, 'Postcode is required')
		.refine(
			(val) => /^\d{4,5}$/.test(val.trim()),
			{ message: 'Postcode must be 4 or 5 digits (e.g., 6000 or 12345)' }
		)
		.trim(),
	coordinates: z
		.array(z.number())
		.length(2)
		.optional()
		.refine(
			(coords) => {
				if (!coords || coords.length !== 2) return true;
				const [lon, lat] = coords;
				return lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90;
			},
			{ message: 'Coordinates must be [longitude, latitude] with valid ranges' }
		),
});

/**
 * Australian phone number validation
 * Supports both mobile and landline formats
 * Mobile: +614XXXXXXXX (starts with 4)
 * Landline: +612XXXXXXXX, +613XXXXXXXX, +617XXXXXXXX, +618XXXXXXXX
 */
const australianPhoneSchema = z
	.string()
	.optional()
	.refine(
		(val) => {
			if (!val || val.trim() === '') return true; // Optional field
			
			// Remove all spaces, dashes, and parentheses for validation
			let cleaned = val.replace(/[\s\-()]/g, '');
			
			// Must start with +61
			if (!cleaned.startsWith('+61')) return false;
			
			// Extract digits after +61
			let digits = cleaned.slice(3);
			
			// Remove leading 0 if present (common mistake: +61 0XX XXX XXX)
			if (digits.startsWith('0')) {
				digits = digits.slice(1);
			}
			
			// Must be exactly 9 digits after +61
			if (!/^\d{9}$/.test(digits)) return false;
			
			// Mobile numbers must start with 4 (after +61)
			// Landline numbers must start with 2, 3, 7, or 8 (after +61)
			const firstDigit = digits[0];
			return ['2', '3', '4', '7', '8'].includes(firstDigit);
		},
		{
			message: 'Enter a valid Australian number: +61 followed by 9 digits (mobile: +61 4XX XXX XXX, landline: +61 2/3/7/8XX XXX XXX). Remove any leading 0 after +61.'
		}
	);

/**
 * Emergency contact schema
 */
const emergencyContactSchema = z
	.object({
		name: z.string().trim().optional(),
		phone: australianPhoneSchema,
	})
	.optional();

/**
 * Date preprocessing helper
 * Handles empty strings, null, undefined, and invalid dates gracefully
 */
const datePreprocess = (val) => {
	// Handle empty strings, null, undefined
	if (!val || val === '' || val === null) return undefined;
	// If it's already a Date object, check if it's valid
	if (val instanceof Date) {
		return isNaN(val.getTime()) ? undefined : val;
	}
	// Try to parse as date
	const date = new Date(val);
	return isNaN(date.getTime()) ? undefined : date;
};

/**
 * Optional date schema with preprocessing
 */
const optionalDateSchema = z.preprocess(datePreprocess, z.date().optional());

module.exports = {
	addressSchema,
	australianPhoneSchema,
	emergencyContactSchema,
	datePreprocess,
	optionalDateSchema,
};

