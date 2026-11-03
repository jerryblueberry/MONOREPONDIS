/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENT PROFILE COMPLETENESS SERVICE
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Production-ready, dynamic completeness calculation service for client profiles.
 * 
 * Features:
 * - Configurable section weights
 * - Field-level completeness tracking
 * - Dynamic field validation
 * - Extensible architecture
 * - Best practices implementation
 * 
 * Architecture:
 * - Section-based calculation with configurable weights
 * - Field-level validation functions
 * - Percentage distribution across sections
 * - Admin override support
 * 
 * @module services/clientProfileCompletenessService
 */

const logger = require('../config/logger').logger;

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIGURATION - DYNAMIC SECTION WEIGHTS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Default section weights configuration
 * These can be overridden per client type or admin requirements
 * 
 * Weights must sum to 1.0 (100%)
 */
const DEFAULT_SECTION_WEIGHTS = {
  basicInformation: 0.6,    // 60% - Required for onboarding
  carePreferences: 0.05,     // 5% - Optional, care preferences (supportCategories, serviceRegions, etc.)
  communication: 0.05,       // 5% - Optional, communication preferences (preferredMethod, preferredLanguage)
  otherDetails: 0.1,         // 10% - Optional, other admin-defined requirements (consents, etc.)
  documents: 0.1,            // 10% - Optional, admin can request
  subscription: 0.1,         // 10% - Optional, for billing setup
};

/**
 * Field-level validation configuration
 * Defines which fields are required/optional for each section
 */
const FIELD_VALIDATION_CONFIG = {
  basicInformation: {
    // Required fields for individual accounts
    individual: {
      required: ['accountType', 'firstName', 'lastName', 'email', 'phone', 'address'],
      optional: ['ndisNumber', 'emergencyContact'],
      // Address sub-fields - street is OPTIONAL, only suburb/state/postcode are required
      addressFields: ['suburb', 'state', 'postcode'], // Required address fields
      addressOptionalFields: ['street'], // Optional address fields
    },
    // Required fields for organization accounts
    organization: {
      required: ['accountType', 'organizationName', 'abn', 'email', 'phone', 'address'],
      optional: ['ndisNumber', 'emergencyContact'],
      // Address sub-fields - street is OPTIONAL, only suburb/state/postcode are required
      addressFields: ['suburb', 'state', 'postcode'], // Required address fields
      addressOptionalFields: ['street'], // Optional address fields
    },
  },
  documents: {
    // Documents are optional but contribute to completeness if present
    minDocuments: 0, // Minimum documents required (0 = optional)
    targetDocuments: 1, // Target number of documents for full credit (can be increased for premium clients)
  },
  carePreferences: {
    // Care preferences fields (optional - only for individual clients)
    // Key fields that indicate preferences are set
    keyFields: [
      'preferences.supportCategories',
      'preferences.serviceRegions',
    ],
    // Additional preference fields that contribute to completeness
    additionalFields: [
      'preferences.workerPreferences.preferredGender',
      'preferences.workerPreferences.preferredAgeGroup',
      'preferences.culturalPreferences.dietaryRequirements.restrictions',
      'preferences.availability',
      'preferences.serviceDelivery.inPerson',
    ],
    // Minimum key fields required to count as "complete"
    minKeyFields: 1, // At least supportCategories OR serviceRegions
  },
  communication: {
    // Communication preferences fields
    fields: [
      'contactPreferences.preferredMethod',
      'contactPreferences.preferredLanguage',
    ],
    // Minimum fields required to count as "complete"
    minFields: 1,
  },
  subscription: {
    // Subscription is optional
    requiredFields: ['planType', 'status'],
    activeStatus: 'active',
  },
  otherDetails: {
    // Other details fields that contribute to completeness (excluding communication preferences)
    fields: [
      'consents.dataSharing',
      'consents.marketingEmails',
    ],
    // Minimum fields required to count as "complete"
    minFields: 1,
  },
};

// ═══════════════════════════════════════════════════════════════════════════════
// FIELD-LEVEL VALIDATION FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Check if basic information is complete with partial credit support
 * Validates all required fields based on account type
 * Provides partial credit for partially completed sections
 * 
 * @param {Object} profile - Client profile object
 * @returns {Object} { isComplete: boolean, missingFields: string[], completedFields: string[], completionRate: number, partialCredit: number }
 */
function validateBasicInformation(profile) {
  const accountType = profile.accountType;
  const config = FIELD_VALIDATION_CONFIG.basicInformation[accountType] || FIELD_VALIDATION_CONFIG.basicInformation.individual;
  
  const missingFields = [];
  const completedFields = [];
  const fieldDetails = {}; // Track individual field completion status
  
  // Check required fields with detailed validation
  for (const field of config.required) {
    if (field === 'address') {
      // Special handling for address (nested object)
      // PRODUCTION-READY: Only required fields (suburb, state, postcode) are validated
      // Street is optional and doesn't affect completion
      const address = profile.address;
      const addressFieldDetails = {};
      let completedAddressFields = 0;
      const requiredAddressFields = config.addressFields || ['suburb', 'state', 'postcode']; // Required fields only
      const optionalAddressFields = config.addressOptionalFields || ['street']; // Optional fields
      let totalAddressFields = requiredAddressFields.length;
      
      if (address && typeof address === 'object') {
        // Check required address fields (suburb, state, postcode)
        for (const addrField of requiredAddressFields) {
          const value = address[addrField];
          const isFilled = value !== undefined && value !== null && String(value).trim() !== '';
          addressFieldDetails[addrField] = isFilled;
          
          if (isFilled) {
            completedAddressFields++;
          } else {
            missingFields.push(`address.${addrField}`);
          }
        }
        
        // Track optional fields (don't count as missing, but track completion)
        for (const addrField of optionalAddressFields) {
          const value = address[addrField];
          const isFilled = value !== undefined && value !== null && String(value).trim() !== '';
          addressFieldDetails[addrField] = isFilled;
        }
      } else {
        // Address object doesn't exist - all required fields missing
        requiredAddressFields.forEach(addrField => {
          missingFields.push(`address.${addrField}`);
        });
      }
      
      // Address is complete only if ALL REQUIRED sub-fields are filled
      // Optional fields (like street) don't affect completion
      const addressCompletionRate = totalAddressFields > 0 
        ? (completedAddressFields / totalAddressFields) * 100 
        : 0;
      
      fieldDetails.address = {
        completionRate: addressCompletionRate,
        completedFields: completedAddressFields,
        totalFields: totalAddressFields,
        details: addressFieldDetails,
      };
      
      if (addressCompletionRate === 100) {
        completedFields.push('address');
      } else if (addressCompletionRate > 0) {
        // Partial completion - track for partial credit
        completedFields.push('address (partial)');
      }
    } else if (field === 'email' || field === 'phone') {
      // These come from user model, check if profile has reference
      // For now, assume they're present if profile exists (user model handles these)
      completedFields.push(field);
      fieldDetails[field] = { completionRate: 100, isComplete: true };
    } else {
      const value = profile[field];
      const isFilled = value !== undefined && value !== null && String(value).trim() !== '';
      
      fieldDetails[field] = { completionRate: isFilled ? 100 : 0, isComplete: isFilled };
      
      if (isFilled) {
        completedFields.push(field);
      } else {
        missingFields.push(field);
      }
    }
  }
  
  // Check optional fields (don't count as missing, but track completion)
  for (const field of config.optional) {
    if (field === 'emergencyContact') {
      const ec = profile.emergencyContact;
      const hasName = ec?.name && String(ec.name).trim() !== '';
      const hasPhone = ec?.phone && String(ec.phone).trim() !== '';
      const isComplete = hasName || hasPhone;
      
      fieldDetails.emergencyContact = {
        completionRate: isComplete ? 100 : 0,
        isComplete,
        hasName,
        hasPhone,
      };
      
      if (isComplete) {
        completedFields.push('emergencyContact');
      }
    } else {
      const value = profile[field];
      const isFilled = value !== undefined && value !== null && String(value).trim() !== '';
      
      fieldDetails[field] = { completionRate: isFilled ? 100 : 0, isComplete: isFilled };
      
      if (isFilled) {
        completedFields.push(field);
      }
    }
  }
  
  // Calculate completion rate for required fields only
  const requiredCompletedCount = completedFields.filter(f => {
    if (f === 'address (partial)') return false; // Handle partial separately
    return config.required.includes(f) || f.startsWith('address');
  }).length;
  
  // Handle address as single field but with partial credit
  // PRODUCTION-READY: Only check required address fields (suburb, state, postcode)
  const requiredAddressFields = config.addressFields || ['suburb', 'state', 'postcode'];
  const hasAddress = profile.address && typeof profile.address === 'object';
  const addressFieldsCompleted = hasAddress 
    ? requiredAddressFields.filter(af => {
        const value = profile.address[af];
        return value !== undefined && value !== null && String(value).trim() !== '';
      }).length
    : 0;
  const addressFieldsTotal = requiredAddressFields.length;
  const addressCompletionRate = addressFieldsTotal > 0 
    ? (addressFieldsCompleted / addressFieldsTotal) * 100 
    : 0;
  
  // Count address as completed only if 100% of REQUIRED fields are complete
  // Optional fields (street) don't affect completion
  const effectiveRequiredCount = config.required.length;
  let completedRequiredCount = 0;
  
  for (const field of config.required) {
    if (field === 'address') {
      // Address is complete if all required fields (suburb, state, postcode) are filled
      // Street is optional and doesn't affect completion
      if (addressCompletionRate === 100) {
        completedRequiredCount++;
      }
    } else if (field === 'email' || field === 'phone') {
      completedRequiredCount++; // Assumed present (from user model)
    } else {
      const value = profile[field];
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        completedRequiredCount++;
      }
    }
  }
  
  const completionRate = effectiveRequiredCount > 0 
    ? (completedRequiredCount / effectiveRequiredCount) * 100 
    : 100;
  
  const isComplete = completionRate === 100;
  
  // Calculate partial credit (0-100% of section weight)
  // For address, give proportional credit based on sub-field completion
  let partialCredit = 0;
  if (!isComplete && completionRate > 0) {
    // Calculate weighted partial credit
    let weightedCompletion = 0;
    const fieldWeights = {}; // Equal weight for each required field
    
    for (const field of config.required) {
      if (field === 'address') {
        // Address gets credit proportional to REQUIRED sub-field completion
        // Only required fields (suburb, state, postcode) count, street is optional
        weightedCompletion += addressCompletionRate / 100;
      } else if (field === 'email' || field === 'phone') {
        weightedCompletion += 1; // Assumed complete (from user model)
      } else {
        const value = profile[field];
        if (value !== undefined && value !== null && String(value).trim() !== '') {
          weightedCompletion += 1;
        }
      }
    }
    
    partialCredit = (weightedCompletion / effectiveRequiredCount) * 100;
  } else if (isComplete) {
    partialCredit = 100;
  }
  
  return {
    isComplete,
    missingFields,
    completedFields,
    completionRate,
    partialCredit,
    fieldDetails,
    addressCompletionRate: addressCompletionRate,
    addressFieldsCompleted,
    addressFieldsTotal,
  };
}

/**
 * Check if documents section is complete with partial credit support
 * Provides proportional credit based on document count vs target
 * 
 * @param {Object} profile - Client profile object
 * @returns {Object} { isComplete: boolean, documentCount: number, completionRate: number, partialCredit: number }
 */
function validateDocuments(profile) {
  const config = FIELD_VALIDATION_CONFIG.documents;
  const documents = profile.documents || [];
  const documentCount = documents.length;
  
  // Target document count for full credit (configurable, default: 1)
  const targetDocuments = config.targetDocuments || 1;
  const minDocuments = config.minDocuments || 0;
  
  // Calculate completion rate (0-100%)
  // If target is 1, then 1+ documents = 100%
  // If target is higher, scale proportionally
  let completionRate = 0;
  if (documentCount >= targetDocuments) {
    completionRate = 100; // Full credit
  } else if (documentCount > 0) {
    // Partial credit: scale from 0% to 100% based on document count
    // Example: target=3, count=2 → 66.67%
    completionRate = (documentCount / targetDocuments) * 100;
  } else {
    completionRate = 0;
  }
  
  // Cap completion rate at 100%
  completionRate = Math.min(100, Math.max(0, completionRate));
  
  const isComplete = documentCount >= minDocuments && completionRate === 100;
  
  // Partial credit (0-100% of section weight)
  const partialCredit = completionRate;
  
  return {
    isComplete,
    documentCount,
    minRequired: minDocuments,
    targetDocuments,
    completionRate,
    partialCredit,
  };
}

/**
 * Check if subscription section is complete with partial credit support
 * Provides partial credit for pending/trial subscriptions
 * 
 * @param {Object} profile - Client profile object
 * @returns {Object} { isComplete: boolean, hasActiveSubscription: boolean, completionRate: number, partialCredit: number }
 */
function validateSubscription(profile) {
  const config = FIELD_VALIDATION_CONFIG.subscription;
  const subscription = profile.subscription || {};
  
  const hasRequiredFields = config.requiredFields.every(
    field => subscription[field] !== undefined && subscription[field] !== null
  );
  
  const planType = subscription.planType;
  const status = subscription.status;
  
  // Determine subscription state and credit
  let completionRate = 0;
  let partialCredit = 0;
  let hasActiveSubscription = false;
  let subscriptionState = 'none';
  
  if (!hasRequiredFields || planType === 'none' || !planType) {
    completionRate = 0;
    subscriptionState = 'none';
  } else {
    // Has required fields and plan type
    if (status === config.activeStatus) {
      // Active subscription - full credit
      completionRate = 100;
      partialCredit = 100;
      hasActiveSubscription = true;
      subscriptionState = 'active';
    } else if (status === 'pending' || status === 'trial') {
      // Pending or trial - partial credit (50% of section weight)
      completionRate = 50;
      partialCredit = 50;
      subscriptionState = status;
    } else if (status === 'cancelled' || status === 'expired') {
      // Cancelled or expired - no credit
      completionRate = 0;
      subscriptionState = status;
    } else {
      // Other status - no credit
      completionRate = 0;
      subscriptionState = status || 'unknown';
    }
  }
  
  const isComplete = hasRequiredFields && hasActiveSubscription;
  
  return {
    isComplete,
    hasActiveSubscription,
    hasRequiredFields,
    completionRate,
    partialCredit,
    subscriptionState,
    planType,
    status,
  };
}

/**
 * Check if care preferences section is complete with proportional weighting
 * Provides partial credit based on number of preference fields filled
 * Only applicable for individual clients (organizations don't use profile preferences)
 * 
 * @param {Object} profile - Client profile object
 * @returns {Object} { isComplete: boolean, completedFields: string[], fieldCount: number, completionRate: number, partialCredit: number }
 */
function validateCarePreferences(profile) {
  const config = FIELD_VALIDATION_CONFIG.carePreferences;
  const preferences = profile.preferences || {};
  const completedFields = [];
  const fieldDetails = {};
  
  // Organizations don't use profile preferences - return empty result
  if (profile.accountType === 'organization') {
    return {
      isComplete: false,
      completedFields: [],
      fieldCount: 0,
      totalFields: config.keyFields.length + config.additionalFields.length,
      completionRate: 0,
      partialCredit: 0,
      fieldDetails: {},
      applicable: false,
      reason: 'Organizations do not use profile preferences',
    };
  }
  
  const totalFields = config.keyFields.length + config.additionalFields.length;
  let keyFieldsCompleted = 0;
  let additionalFieldsCompleted = 0;
  
  // Check key fields (supportCategories, serviceRegions)
  for (const fieldPath of config.keyFields) {
    const parts = fieldPath.split('.');
    let value = profile;
    
    // Navigate nested object
    for (const part of parts) {
      value = value?.[part];
      if (value === undefined || value === null) break;
    }
    
    // Check if field has a value
    let isCompleted = false;
    if (value !== undefined && value !== null) {
      if (Array.isArray(value) && value.length > 0) {
        isCompleted = true;
      } else if (typeof value === 'string' && value.trim() !== '') {
        isCompleted = true;
      }
    }
    
    fieldDetails[fieldPath] = {
      isCompleted,
      value: isCompleted ? (Array.isArray(value) ? `${value.length} items` : value.substring(0, 50)) : null,
    };
    
    if (isCompleted) {
      completedFields.push(fieldPath);
      keyFieldsCompleted++;
    }
  }
  
  // Check additional fields
  for (const fieldPath of config.additionalFields) {
    const parts = fieldPath.split('.');
    let value = profile;
    
    // Navigate nested object
    for (const part of parts) {
      value = value?.[part];
      if (value === undefined || value === null) break;
    }
    
    // Check if field has a value
    let isCompleted = false;
    if (value !== undefined && value !== null) {
      if (typeof value === 'boolean') {
        isCompleted = true;
      } else if (typeof value === 'string' && value.trim() !== '') {
        isCompleted = true;
      } else if (Array.isArray(value) && value.length > 0) {
        isCompleted = true;
      }
    }
    
    fieldDetails[fieldPath] = {
      isCompleted,
      value: isCompleted ? (typeof value === 'string' ? value.substring(0, 50) : value) : null,
    };
    
    if (isCompleted) {
      completedFields.push(fieldPath);
      additionalFieldsCompleted++;
    }
  }
  
  const fieldCount = completedFields.length;
  
  // Calculate completion rate
  // Key fields are weighted more heavily (60% of section credit)
  // Additional fields contribute remaining 40%
  const keyFieldsWeight = 0.6;
  const additionalFieldsWeight = 0.4;
  
  const keyFieldsRate = config.keyFields.length > 0 
    ? (keyFieldsCompleted / config.keyFields.length) * 100 
    : 0;
  const additionalFieldsRate = config.additionalFields.length > 0 
    ? (additionalFieldsCompleted / config.additionalFields.length) * 100 
    : 0;
  
  const completionRate = (keyFieldsRate * keyFieldsWeight) + (additionalFieldsRate * additionalFieldsWeight);
  
  // Section is "complete" if minimum key fields are filled
  const isComplete = keyFieldsCompleted >= config.minKeyFields;
  
  // Partial credit is proportional to completion rate
  const partialCredit = completionRate;
  
  return {
    isComplete,
    completedFields,
    fieldCount,
    totalFields,
    keyFieldsCompleted,
    additionalFieldsCompleted,
    completionRate,
    partialCredit,
    fieldDetails,
    applicable: true,
  };
}

/**
 * Check if communication preferences section is complete with proportional weighting
 * Provides partial credit based on number of communication fields filled
 * 
 * @param {Object} profile - Client profile object
 * @returns {Object} { isComplete: boolean, completedFields: string[], fieldCount: number, completionRate: number, partialCredit: number }
 */
function validateCommunication(profile) {
  const config = FIELD_VALIDATION_CONFIG.communication;
  const completedFields = [];
  const fieldDetails = {};
  const totalFields = config.fields.length;
  
  // Check each configured field with detailed tracking
  for (const fieldPath of config.fields) {
    const parts = fieldPath.split('.');
    let value = profile;
    
    // Navigate nested object
    for (const part of parts) {
      value = value?.[part];
      if (value === undefined || value === null) break;
    }
    
    // Check if field has a value
    let isCompleted = false;
    if (value !== undefined && value !== null) {
      if (typeof value === 'boolean') {
        isCompleted = true;
      } else if (typeof value === 'string' && value.trim() !== '') {
        isCompleted = true;
      } else if (Array.isArray(value) && value.length > 0) {
        isCompleted = true;
      }
    }
    
    fieldDetails[fieldPath] = {
      isCompleted,
      value: isCompleted ? (typeof value === 'string' ? value.substring(0, 50) : value) : null,
    };
    
    if (isCompleted) {
      completedFields.push(fieldPath);
    }
  }
  
  const fieldCount = completedFields.length;
  
  // Calculate completion rate (proportional to fields filled)
  const completionRate = totalFields > 0 
    ? (fieldCount / totalFields) * 100 
    : 0;
  
  // Section is "complete" if minimum required fields are filled
  const isComplete = fieldCount >= config.minFields;
  
  // Partial credit is proportional to completion rate
  const partialCredit = completionRate;
  
  return {
    isComplete,
    completedFields,
    fieldCount,
    totalFields,
    minRequired: config.minFields,
    completionRate,
    partialCredit,
    fieldDetails,
  };
}

/**
 * Check if other details section is complete with proportional weighting
 * Provides partial credit based on number of fields filled vs total fields
 * 
 * @param {Object} profile - Client profile object
 * @returns {Object} { isComplete: boolean, completedFields: string[], fieldCount: number, completionRate: number, partialCredit: number }
 */
function validateOtherDetails(profile) {
  const config = FIELD_VALIDATION_CONFIG.otherDetails;
  const completedFields = [];
  const fieldDetails = {};
  const totalFields = config.fields.length;
  
  // Check each configured field with detailed tracking
  for (const fieldPath of config.fields) {
    const parts = fieldPath.split('.');
    let value = profile;
    
    // Navigate nested object
    for (const part of parts) {
      value = value?.[part];
      if (value === undefined || value === null) break;
    }
    
    // Check if field has a value
    let isCompleted = false;
    if (value !== undefined && value !== null) {
      if (typeof value === 'boolean') {
        isCompleted = true;
      } else if (typeof value === 'string' && value.trim() !== '') {
        isCompleted = true;
      } else if (Array.isArray(value) && value.length > 0) {
        isCompleted = true;
      }
    }
    
    fieldDetails[fieldPath] = {
      isCompleted,
      value: isCompleted ? (typeof value === 'string' ? value.substring(0, 50) : value) : null,
    };
    
    if (isCompleted) {
      completedFields.push(fieldPath);
    }
  }
  
  const fieldCount = completedFields.length;
  
  // Calculate completion rate (proportional to fields filled)
  // Example: 4 total fields, 2 filled → 50% completion rate
  const completionRate = totalFields > 0 
    ? (fieldCount / totalFields) * 100 
    : 0;
  
  // Section is "complete" if minimum required fields are filled
  // But credit is proportional to actual completion
  const isComplete = fieldCount >= config.minFields;
  
  // Partial credit is proportional to completion rate
  // Example: 2/4 fields = 50% → gives 50% of section weight (10% * 0.5 = 5%)
  const partialCredit = completionRate;
  
  return {
    isComplete,
    completedFields,
    fieldCount,
    totalFields,
    minRequired: config.minFields,
    completionRate,
    partialCredit,
    fieldDetails,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN COMPLETENESS CALCULATION FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calculate profile completeness with detailed breakdown
 * 
 * @param {Object} profile - Client profile object
 * @param {Object} options - Optional configuration
 * @param {Object} options.customWeights - Custom section weights (overrides defaults)
 * @param {boolean} options.onboardingMode - If true, basic info complete = 100% overall (for onboarding)
 * @returns {Object} Completeness calculation result
 */
function calculateCompleteness(profile, options = {}) {
  const { customWeights = null, onboardingMode = false } = options;
  
  // Use custom weights if provided, otherwise use defaults
  const sectionWeights = customWeights || DEFAULT_SECTION_WEIGHTS;
  
  // Validate weights sum to 1.0
  const totalWeight = Object.values(sectionWeights).reduce((sum, weight) => sum + weight, 0);
  if (Math.abs(totalWeight - 1.0) > 0.001) {
    logger.warn('Section weights do not sum to 1.0', {
      totalWeight,
      sectionWeights,
      profileId: profile._id,
    });
  }
  
  let percentage = 0;
  const completedSteps = {};
  const sectionDetails = {};
  
  // ─── Basic Information (60% of total) ────────────────────────────────────────
  // PRODUCTION-READY: Uses partial credit instead of binary completion
  const basicInfoResult = validateBasicInformation(profile);
  const basicInfoContribution = (basicInfoResult.partialCredit / 100) * sectionWeights.basicInformation * 100;
  percentage += basicInfoContribution;
  completedSteps.basicInformation = basicInfoResult.isComplete;
  sectionDetails.basicInformation = {
    ...basicInfoResult,
    weight: sectionWeights.basicInformation,
    contribution: basicInfoContribution,
    contributionPercentage: basicInfoResult.partialCredit, // Percentage of section completed
  };
  
  // ─── Care Preferences (5% of total) ──────────────────────────────────────────
  // PRODUCTION-READY: Uses partial credit based on preference fields filled
  // Only applicable for individual clients (organizations don't use profile preferences)
  const carePreferencesResult = validateCarePreferences(profile);
  const carePreferencesContribution = carePreferencesResult.applicable !== false
    ? (carePreferencesResult.partialCredit / 100) * (sectionWeights.carePreferences || 0) * 100
    : 0;
  percentage += carePreferencesContribution;
  completedSteps.carePreferences = carePreferencesResult.isComplete;
  sectionDetails.carePreferences = {
    ...carePreferencesResult,
    weight: sectionWeights.carePreferences || 0,
    contribution: carePreferencesContribution,
    contributionPercentage: carePreferencesResult.partialCredit, // Percentage of section completed
  };
  
  // ─── Communication Preferences (5% of total) ──────────────────────────────────
  // PRODUCTION-READY: Uses partial credit based on communication fields filled
  const communicationResult = validateCommunication(profile);
  const communicationContribution = (communicationResult.partialCredit / 100) * (sectionWeights.communication || 0) * 100;
  percentage += communicationContribution;
  completedSteps.communication = communicationResult.isComplete;
  sectionDetails.communication = {
    ...communicationResult,
    weight: sectionWeights.communication || 0,
    contribution: communicationContribution,
    contributionPercentage: communicationResult.partialCredit, // Percentage of section completed
  };
  
  // ─── Documents (10% of total) ────────────────────────────────────────────────
  // PRODUCTION-READY: Uses partial credit based on document count vs target
  const documentsResult = validateDocuments(profile);
  const documentsContribution = (documentsResult.partialCredit / 100) * sectionWeights.documents * 100;
  percentage += documentsContribution;
  completedSteps.documents = documentsResult.isComplete;
  sectionDetails.documents = {
    ...documentsResult,
    weight: sectionWeights.documents,
    contribution: documentsContribution,
    contributionPercentage: documentsResult.partialCredit, // Percentage of section completed
  };
  
  // ─── Subscription (10% of total) ──────────────────────────────────────────────
  // PRODUCTION-READY: Uses partial credit for pending/trial subscriptions
  const subscriptionResult = validateSubscription(profile);
  const subscriptionContribution = (subscriptionResult.partialCredit / 100) * (sectionWeights.subscription || 0) * 100;
  percentage += subscriptionContribution;
  completedSteps.subscription = subscriptionResult.isComplete;
  sectionDetails.subscription = {
    ...subscriptionResult,
    weight: sectionWeights.subscription || 0,
    contribution: subscriptionContribution,
    contributionPercentage: subscriptionResult.partialCredit, // Percentage of section completed
  };
  
  // ─── Other Details (10% of total) ──────────────────────────────────────────────
  // PRODUCTION-READY: Uses proportional credit based on fields filled
  const otherDetailsResult = validateOtherDetails(profile);
  const otherDetailsContribution = (otherDetailsResult.partialCredit / 100) * sectionWeights.otherDetails * 100;
  percentage += otherDetailsContribution;
  completedSteps.otherDetails = otherDetailsResult.isComplete;
  sectionDetails.otherDetails = {
    ...otherDetailsResult,
    weight: sectionWeights.otherDetails,
    contribution: otherDetailsContribution,
    contributionPercentage: otherDetailsResult.partialCredit, // Percentage of section completed
  };
  
  // ─── ONBOARDING MODE: Basic info complete = 100% overall ────────────────────────
  // For onboarding, only basic information is required
  // When basic info is 100% complete, overall completeness = 100%
  if (onboardingMode && completedSteps.basicInformation) {
    percentage = 100;
    
    logger.debug('Onboarding mode: Basic info complete = 100% overall', {
      profileId: profile._id,
      basicInfoComplete: completedSteps.basicInformation,
      basicInfoContribution: basicInfoContribution,
      calculatedPercentage: percentage,
      onboardingMode: true,
    });
  }
  
  // Cap at 100% maximum (ensure never exceeds 100%)
  percentage = Math.min(100, Math.max(0, Math.round(percentage)));
  
  return {
    percentage,
    completedSteps,
    sectionDetails,
    sectionWeights,
    onboardingMode, // Include mode in result for debugging
    calculationBreakdown: {
      basicInformation: `${sectionDetails.basicInformation.contribution.toFixed(1)}%`,
      carePreferences: `${sectionDetails.carePreferences.contribution.toFixed(1)}%`,
      communication: `${sectionDetails.communication.contribution.toFixed(1)}%`,
      otherDetails: `${sectionDetails.otherDetails.contribution.toFixed(1)}%`,
      documents: `${sectionDetails.documents.contribution.toFixed(1)}%`,
      subscription: `${sectionDetails.subscription.contribution.toFixed(1)}%`,
      total: `${percentage}%`,
    },
  };
}

/**
 * Get field-level completeness details
 * Useful for showing progress bars or field completion status
 * 
 * @param {Object} profile - Client profile object
 * @returns {Object} Field-level completeness breakdown
 */
function getFieldLevelCompleteness(profile) {
  const basicInfo = validateBasicInformation(profile);
  const carePreferences = validateCarePreferences(profile);
  const communication = validateCommunication(profile);
  const documents = validateDocuments(profile);
  const subscription = validateSubscription(profile);
  const otherDetails = validateOtherDetails(profile);
  
  return {
    basicInformation: {
      ...basicInfo,
      fields: {
        required: basicInfo.completedFields.filter(f => 
          FIELD_VALIDATION_CONFIG.basicInformation[profile.accountType]?.required.includes(f) ||
          f.startsWith('address')
        ),
        optional: basicInfo.completedFields.filter(f => 
          FIELD_VALIDATION_CONFIG.basicInformation[profile.accountType]?.optional.includes(f)
        ),
        missing: basicInfo.missingFields,
      },
    },
    carePreferences: {
      ...carePreferences,
      fields: {
        completed: carePreferences.completedFields,
        total: carePreferences.totalFields,
        keyFieldsCompleted: carePreferences.keyFieldsCompleted,
        additionalFieldsCompleted: carePreferences.additionalFieldsCompleted,
        details: carePreferences.fieldDetails,
        applicable: carePreferences.applicable,
      },
    },
    communication: {
      ...communication,
      fields: {
        completed: communication.completedFields,
        total: communication.totalFields,
        details: communication.fieldDetails,
      },
    },
    documents: {
      ...documents,
      fields: {
        uploaded: documents.documentCount,
        required: documents.minRequired,
        target: documents.targetDocuments,
      },
    },
    subscription: {
      ...subscription,
      fields: {
        planType: profile.subscription?.planType || null,
        status: profile.subscription?.status || null,
        state: subscription.subscriptionState,
      },
    },
    otherDetails: {
      ...otherDetails,
      fields: {
        completed: otherDetails.completedFields,
        total: otherDetails.totalFields,
        details: otherDetails.fieldDetails,
      },
    },
  };
}

/**
 * Get suggestions for next fields to complete
 * Useful for UI to guide users on what to fill next
 * 
 * @param {Object} profile - Client profile object
 * @returns {Object} Suggestions organized by priority
 */
function getCompletionSuggestions(profile) {
  const suggestions = {
    highPriority: [],
    mediumPriority: [],
    lowPriority: [],
    nextSteps: [],
  };
  
  const basicInfo = validateBasicInformation(profile);
  const carePreferences = validateCarePreferences(profile);
  const communication = validateCommunication(profile);
  const documents = validateDocuments(profile);
  const subscription = validateSubscription(profile);
  const otherDetails = validateOtherDetails(profile);
  
  // High Priority: Required fields in Basic Information
  if (!basicInfo.isComplete) {
    basicInfo.missingFields.forEach(field => {
      let fieldLabel = field;
      let description = '';
      
      if (field === 'address') {
        // Check which address sub-fields are missing
        const missingSubFields = [];
        if (basicInfo.fieldDetails?.address?.details) {
          Object.entries(basicInfo.fieldDetails.address.details).forEach(([subField, isFilled]) => {
            if (!isFilled) {
              missingSubFields.push(subField);
            }
          });
        }
        
        if (missingSubFields.length > 0) {
          suggestions.highPriority.push({
            field: 'address',
            missingSubFields,
            label: 'Complete Address',
            description: `Fill in: ${missingSubFields.join(', ')}`,
            section: 'basicInformation',
            weight: 60,
            completionImpact: `Completing address will add ${((basicInfo.addressFieldsCompleted + missingSubFields.length) / basicInfo.addressFieldsTotal) * 60}% to your profile`,
          });
        }
      } else {
        // Map field names to user-friendly labels
        const fieldLabels = {
          accountType: 'Account Type',
          firstName: 'First Name',
          lastName: 'Last Name',
          organizationName: 'Organization Name',
          abn: 'ABN',
          email: 'Email',
          phone: 'Phone',
        };
        
        suggestions.highPriority.push({
          field,
          label: fieldLabels[field] || field,
          description: `Required field for profile completion`,
          section: 'basicInformation',
          weight: 60,
          completionImpact: `Completing this field will add ${(1 / basicInfo.addressFieldsTotal + 5) * 60}% to your profile`,
        });
      }
    });
  }
  
  // Medium Priority: Care Preferences (if applicable and incomplete)
  if (carePreferences.applicable && !carePreferences.isComplete) {
    const missingKeyFields = FIELD_VALIDATION_CONFIG.carePreferences.keyFields.filter(
      field => !carePreferences.completedFields.includes(field)
    );
    
    if (missingKeyFields.length > 0) {
      suggestions.mediumPriority.push({
        field: 'carePreferences',
        label: 'Set Care Preferences',
        description: `Set your care preferences (support categories, service regions) to increase profile completeness`,
        section: 'carePreferences',
        weight: 5,
        completionImpact: `Setting care preferences will add up to 5% to your profile`,
        missingFields: missingKeyFields,
      });
    }
  }
  
  // Medium Priority: Communication Preferences (if incomplete)
  if (!communication.isComplete) {
    const missingFields = FIELD_VALIDATION_CONFIG.communication.fields.filter(
      field => !communication.completedFields.includes(field)
    );
    
    if (missingFields.length > 0) {
      suggestions.mediumPriority.push({
        field: 'communication',
        label: 'Set Communication Preferences',
        description: `Set your communication preferences (preferred method, language) to increase profile completeness`,
        section: 'communication',
        weight: 5,
        completionImpact: `Setting communication preferences will add up to 5% to your profile`,
        missingFields,
      });
    }
  }
  
  // Medium Priority: Documents (if none uploaded)
  if (documents.documentCount === 0) {
    suggestions.mediumPriority.push({
      field: 'documents',
      label: 'Upload Documents',
      description: 'Upload at least 1 document to increase your profile completeness',
      section: 'documents',
      weight: 10,
      completionImpact: 'Uploading documents will add up to 10% to your profile',
    });
  } else if (documents.completionRate < 100) {
    suggestions.mediumPriority.push({
      field: 'documents',
      label: 'Upload More Documents',
      description: `You have ${documents.documentCount} document(s). Upload ${documents.targetDocuments - documents.documentCount} more for full credit.`,
      section: 'documents',
      weight: 10,
      completionImpact: `Uploading ${documents.targetDocuments - documents.documentCount} more document(s) will add ${(documents.targetDocuments - documents.documentCount) / documents.targetDocuments * 10}% to your profile`,
    });
  }
  
  // Medium Priority: Subscription (if not active)
  if (!subscription.isComplete && subscription.hasRequiredFields) {
    if (subscription.subscriptionState === 'pending' || subscription.subscriptionState === 'trial') {
      suggestions.mediumPriority.push({
        field: 'subscription',
        label: 'Activate Subscription',
        description: 'Your subscription is pending. Activate it to get full credit.',
        section: 'subscription',
        weight: 10,
        completionImpact: 'Activating subscription will add 5% more to your profile (currently at 50%)',
      });
    } else {
      suggestions.mediumPriority.push({
        field: 'subscription',
        label: 'Set Up Subscription',
        description: 'Set up an active subscription to increase your profile completeness',
        section: 'subscription',
        weight: 10,
        completionImpact: 'Setting up subscription will add up to 10% to your profile',
      });
    }
  }
  
  // Low Priority: Other Details (if partially filled)
  if (otherDetails.completionRate < 100 && otherDetails.completionRate > 0) {
    const missingFields = FIELD_VALIDATION_CONFIG.otherDetails.fields.filter(
      field => !otherDetails.completedFields.includes(field)
    );
    
    if (missingFields.length > 0) {
      suggestions.lowPriority.push({
        field: 'otherDetails',
        label: 'Complete Other Details',
        description: `Fill in remaining fields: ${missingFields.map(f => f.split('.').pop()).join(', ')}`,
        section: 'otherDetails',
        weight: 10,
        completionImpact: `Completing remaining fields will add ${(missingFields.length / otherDetails.totalFields) * 10}% to your profile`,
        missingFields,
      });
    }
  } else if (otherDetails.completionRate === 0) {
    suggestions.lowPriority.push({
      field: 'otherDetails',
      label: 'Set Other Details',
      description: 'Set your consents and other details to increase profile completeness',
      section: 'otherDetails',
      weight: 10,
      completionImpact: 'Setting other details will add up to 10% to your profile',
    });
  }
  
  // Generate next steps (top 3 suggestions)
  suggestions.nextSteps = [
    ...suggestions.highPriority.slice(0, 2),
    ...suggestions.mediumPriority.slice(0, 1),
  ].slice(0, 3);
  
  return suggestions;
}

/**
 * Check consistency between completeness percentage and submission eligibility
 * Ensures admin override doesn't conflict with submission logic
 * 
 * @param {Object} profile - Client profile object
 * @returns {Object} Consistency check result
 */
function checkConsistency(profile) {
  const completenessResult = calculateCompleteness(profile);
  const basicInfoComplete = completenessResult.sectionDetails.basicInformation.isComplete;
  const calculatedPercentage = completenessResult.percentage;
  const adminSetPercentage = profile.profileCompleteness?.adminSetPercentage;
  const actualPercentage = profile.profileCompleteness?.percentage || calculatedPercentage;
  
  const issues = [];
  const warnings = [];
  
  // Check: Basic info complete should allow submission
  if (basicInfoComplete && profile.status === 'draft') {
    warnings.push({
      type: 'auto_submission_eligible',
      message: 'Basic information is complete. Profile is eligible for auto-submission.',
      basicInfoComplete: true,
      currentStatus: profile.status,
    });
  }
  
  // Check: Admin override consistency
  if (adminSetPercentage !== undefined && adminSetPercentage !== null) {
    if (adminSetPercentage < calculatedPercentage) {
      warnings.push({
        type: 'admin_override_lower',
        message: 'Admin-set percentage is lower than calculated percentage.',
        adminSetPercentage,
        calculatedPercentage,
      });
    }
    
    // Check if admin override conflicts with submission eligibility
    if (adminSetPercentage < 60 && basicInfoComplete) {
      issues.push({
        type: 'override_conflict',
        message: 'Admin override percentage is below 60% but basic info is complete. This may prevent auto-submission.',
        adminSetPercentage,
        basicInfoComplete: true,
      });
    }
  }
  
  // Check: Percentage matches calculation
  if (Math.abs(actualPercentage - calculatedPercentage) > 0.1 && !adminSetPercentage) {
    issues.push({
      type: 'percentage_mismatch',
      message: 'Stored percentage does not match calculated percentage.',
      storedPercentage: actualPercentage,
      calculatedPercentage,
    });
  }
  
  return {
    isConsistent: issues.length === 0,
    issues,
    warnings,
    basicInfoComplete,
    calculatedPercentage,
    actualPercentage,
    adminSetPercentage,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Check if a field path affects completeness calculation
 * Useful for determining when to trigger recalculation
 * 
 * @param {string} fieldPath - Field path (e.g., 'address.street', 'documents', 'contactPreferences.preferredMethod')
 * @returns {Object} { affectsCompleteness: boolean, affectedSections: string[] }
 */
function getAffectedSections(fieldPath) {
  const affectedSections = [];
  
  // Basic Information fields
  const basicInfoFields = [
    'accountType', 'firstName', 'lastName', 'organizationName', 'abn',
    'ndisNumber', 'address', 'emergencyContact', 'email', 'phone'
  ];
  if (basicInfoFields.some(field => fieldPath === field || fieldPath.startsWith(`${field}.`))) {
    affectedSections.push('basicInformation');
  }
  
  // Care Preferences fields
  if (fieldPath === 'preferences' || fieldPath.startsWith('preferences.')) {
    affectedSections.push('carePreferences');
  }
  
  // Communication fields
  if (fieldPath.startsWith('contactPreferences.')) {
    affectedSections.push('communication');
  }
  
  // Documents fields
  if (fieldPath === 'documents' || fieldPath.startsWith('documents.')) {
    affectedSections.push('documents');
  }
  
  // Subscription fields
  if (fieldPath === 'subscription' || fieldPath.startsWith('subscription.')) {
    affectedSections.push('subscription');
  }
  
  // Other Details fields (consents, etc.)
  if (fieldPath.startsWith('consents.')) {
    affectedSections.push('otherDetails');
  }
  
  return {
    affectsCompleteness: affectedSections.length > 0,
    affectedSections,
  };
}

/**
 * Get list of all field paths that affect completeness
 * Useful for controllers to know which fields trigger recalculation
 * 
 * @returns {string[]} Array of field paths
 */
/**
 * Get list of all fields that affect completeness calculation
 * Used to determine when to trigger recalculation
 * 
 * @returns {string[]} Array of field paths that affect completeness
 */
function getCompletenessAffectingFields() {
  const fields = [];
  
  // Basic Information fields
  fields.push('accountType', 'firstName', 'lastName', 'organizationName', 'abn', 'ndisNumber', 'emergencyContact');
  fields.push('address', 'address.street', 'address.suburb', 'address.state', 'address.postcode');
  
  // Care Preferences fields
  const carePreferencesConfig = FIELD_VALIDATION_CONFIG.carePreferences;
  fields.push(...carePreferencesConfig.keyFields);
  fields.push(...carePreferencesConfig.additionalFields);
  
  // Communication fields
  const communicationConfig = FIELD_VALIDATION_CONFIG.communication;
  fields.push(...communicationConfig.fields);
  
  // Documents fields
  fields.push('documents');
  
  // Subscription fields
  fields.push('subscription', 'subscription.planType', 'subscription.status');
  
  // Other Details fields
  const otherDetailsConfig = FIELD_VALIDATION_CONFIG.otherDetails;
  fields.push(...otherDetailsConfig.fields);
  
  return fields;
}

module.exports = {
  calculateCompleteness,
  getFieldLevelCompleteness,
  getCompletionSuggestions,
  checkConsistency,
  validateBasicInformation,
  validateCarePreferences,
  validateCommunication,
  validateDocuments,
  validateSubscription,
  validateOtherDetails,
  getAffectedSections,
  getCompletenessAffectingFields,
  DEFAULT_SECTION_WEIGHTS,
  FIELD_VALIDATION_CONFIG,
};
