/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENT PROFILE VALIDATION CONSTANTS
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Centralized constants and enums for client profile validation
 * Used across all validation schemas for consistency
 * 
 * @module validators/clientProfileSchemas/constants
 */

// Account types
const ACCOUNT_TYPES = ['individual', 'organization'];

// Worker preferences
const PREFERRED_WORKER_GENDER = ['any', 'male', 'female', 'non-binary'];
const PREFERRED_AGE_GROUP = ['any', '18-25', '26-40', '41-60', '60+'];

// NDIS support categories
const SUPPORT_CATEGORIES = [
	'core_supports',
	'capacity_building',
	'capital_supports',
	'support_coordination',
	'community_participation',
];

// Availability scheduling
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const TIME_SLOTS = ['morning', 'afternoon', 'evening'];

// Dietary restrictions
const DIETARY_RESTRICTIONS = [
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
];

// Document types
const DOCUMENT_TYPES = [
	'ID',
	'Driving_Licence',
	'NDIS_Plan',
	'ABN_Certificate',
	'Insurance',
	'Consent_Form',
	'Medical_Records',
	'Other',
];

// Communication methods
const COMMUNICATION_METHODS = ['email', 'sms', 'phone', 'portal'];

// Funding types
const FUNDING_TYPES = [
	'self_funded',
	'plan_managed',
	'agency_managed',
	'private_insurance',
	'government',
	'other',
];

// Payment methods
const PAYMENT_METHODS = [
	'invoice',
	'credit_card',
	'direct_debit',
	'manual',
	'other',
];

// Admin note visibility
const NOTE_VISIBILITY = ['internal', 'public'];

// Change types for audit trail
const CHANGE_TYPES = ['create', 'update', 'delete', 'status_change'];

module.exports = {
	ACCOUNT_TYPES,
	PREFERRED_WORKER_GENDER,
	PREFERRED_AGE_GROUP,
	SUPPORT_CATEGORIES,
	DAYS,
	TIME_SLOTS,
	DIETARY_RESTRICTIONS,
	DOCUMENT_TYPES,
	COMMUNICATION_METHODS,
	FUNDING_TYPES,
	PAYMENT_METHODS,
	NOTE_VISIBILITY,
	CHANGE_TYPES,
};

