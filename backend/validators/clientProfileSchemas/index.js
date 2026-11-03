/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENT PROFILE SCHEMAS - MAIN EXPORT
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Centralized export for all client profile validation schemas
 * Provides backward compatibility with existing code
 * Enables granular updates for better API design
 * 
 * @module validators/clientProfileSchemas
 */

// Constants
const constants = require('./constants');

// Shared schemas
const sharedSchemas = require('./sharedSchemas');

// Domain-specific schemas
const basicInformationSchemas = require('./basicInformationSchema');
const preferencesSchemas = require('./preferencesSchema');
const documentsSchemas = require('./documentsSchema');
const enterpriseFieldsSchemas = require('./enterpriseFieldsSchema');
const adminFieldsSchemas = require('./adminFieldsSchema');

// ═══════════════════════════════════════════════════════════════════════════════
// ONBOARDING SCHEMAS (Backward Compatibility)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Step 1 Schema (Basic Information)
 * Used for initial onboarding
 */
const step1Schema = basicInformationSchemas.basicInformationSchema;

/**
 * Step 2 Schema (Preferences)
 * Used for preferences onboarding
 */
const step2Schema = preferencesSchemas.preferencesSchema;

/**
 * Schema mapping for backward compatibility
 */
const schemaByStep = {
	1: step1Schema,
	2: step2Schema,
};

/**
 * Parse data by step (backward compatibility)
 * @param {number} step - Step number (1 or 2)
 * @param {Object} data - Data to validate
 * @param {Object} opts - Options
 * @returns {Object} Validated data
 */
function parseByStep(step, data, opts = {}) {
	const base = schemaByStep[step];
	if (!base) {
		throw new Error(`Invalid step: ${step}. Must be 1 or 2.`);
	}
	return base.parse(data);
}

// ═══════════════════════════════════════════════════════════════════════════════
// GRANULAR UPDATE HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Get schema by field path
 * Useful for dynamic validation based on what fields are being updated
 * 
 * @param {string} fieldPath - Field path (e.g., 'preferences.workerPreferences')
 * @returns {z.ZodSchema|null} Schema for the field or null if not found
 */
function getSchemaByFieldPath(fieldPath) {
	const schemaMap = {
		// Basic information
		'accountType': basicInformationSchemas.basicInformationUpdateSchema,
		'organizationName': basicInformationSchemas.basicInformationUpdateSchema,
		'abn': basicInformationSchemas.basicInformationUpdateSchema,
		'ndisNumber': basicInformationSchemas.basicInformationUpdateSchema,
		'address': basicInformationSchemas.basicInformationUpdateSchema,
		'emergencyContact': basicInformationSchemas.basicInformationUpdateSchema,
		
		// Preferences
		'preferences': preferencesSchemas.preferencesUpdateSchema,
		'preferences.supportCategories': preferencesSchemas.preferencesUpdateSchema,
		'preferences.serviceRegions': preferencesSchemas.preferencesUpdateSchema,
		'preferences.workerPreferences': preferencesSchemas.workerPreferencesUpdateSchema,
		'preferences.availability': preferencesSchemas.availabilityUpdateSchema,
		'preferences.culturalPreferences': preferencesSchemas.culturalPreferencesUpdateSchema,
		'preferences.serviceDelivery': preferencesSchemas.serviceDeliveryUpdateSchema,
		
		// Documents
		'documents': documentsSchemas.documentUpdateSchema,
		
		// Enterprise fields
		'contactPreferences': enterpriseFieldsSchemas.contactPreferencesUpdateSchema,
		'billingPreferences': enterpriseFieldsSchemas.billingPreferencesUpdateSchema,
		'consents': enterpriseFieldsSchemas.consentsUpdateSchema,
		'localeSettings': enterpriseFieldsSchemas.localeSettingsUpdateSchema,
		'carePlanSummary': enterpriseFieldsSchemas.carePlanSummaryUpdateSchema,
		'aiMetadata': enterpriseFieldsSchemas.aiMetadataUpdateSchema,
		
		// Admin fields
		'flags': adminFieldsSchemas.flagsSchema,
		'adminNotes': adminFieldsSchemas.adminNotesUpdateSchema,
		'organizationMembers': adminFieldsSchemas.organizationMembersUpdateSchema,
	};
	
	return schemaMap[fieldPath] || null;
}

/**
 * Validate partial update
 * Automatically selects appropriate schema based on provided fields
 * 
 * @param {Object} data - Data to validate
 * @returns {Object} Validated data
 */
function validatePartialUpdate(data) {
	const topLevelFields = Object.keys(data);
	
	// If updating preferences, use preferences schema
	if (topLevelFields.includes('preferences')) {
		return preferencesSchemas.preferencesUpdateSchema.parse(data);
	}
	
	// If updating basic information fields
	if (topLevelFields.some(field => ['accountType', 'organizationName', 'abn', 'ndisNumber', 'address', 'emergencyContact'].includes(field))) {
		return basicInformationSchemas.basicInformationUpdateSchema.parse(data);
	}
	
	// If updating documents
	if (topLevelFields.includes('documents')) {
		return documentsSchemas.documentUpdateSchema.parse(data);
	}
	
	// If updating enterprise fields
	if (topLevelFields.some(field => ['contactPreferences', 'billingPreferences', 'consents', 'localeSettings', 'carePlanSummary', 'aiMetadata'].includes(field))) {
		return enterpriseFieldsSchemas.enterpriseFieldsUpdateSchema.parse(data);
	}
	
	// If updating admin fields
	if (topLevelFields.some(field => ['flags', 'adminNotes', 'organizationMembers'].includes(field))) {
		// Admin fields should be validated separately with proper authorization
		return data; // Return as-is, validation handled in controller
	}
	
	// Default: try to validate as basic information update
	return basicInformationSchemas.basicInformationUpdateSchema.parse(data);
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

module.exports = {
	// Backward compatibility
	parseByStep,
	schemaByStep,
	step1Schema,
	step2Schema,
	
	// Constants
	...constants,
	
	// Shared schemas
	...sharedSchemas,
	
	// Domain schemas
	basicInformation: basicInformationSchemas,
	preferences: preferencesSchemas,
	documents: documentsSchemas,
	enterpriseFields: enterpriseFieldsSchemas,
	adminFields: adminFieldsSchemas,
	
	// Helper functions
	getSchemaByFieldPath,
	validatePartialUpdate,
};

