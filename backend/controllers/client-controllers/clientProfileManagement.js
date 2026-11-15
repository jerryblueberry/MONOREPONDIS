/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENT PROFILE MANAGEMENT CONTROLLER
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Production-ready controller for managing client profile sections:
 * - Basic Information (accountType, address, org details)
 * - Preferences (support categories, service regions, worker preferences)
 * - Care Plan Summary (NDIS plan, budget tracking)
 * - Communication Preferences (contact methods, language, accessibility)
 * 
 * Features:
 * - PATCH support for partial updates (minimal API calls)
 * - Field-level change tracking for audit trail
 * - Optimized queries (select only needed fields)
 * - Efficient validation (only validate changed fields)
 * 
 * @module controllers/client-controllers/clientProfileManagement
 */

const ClientProfile = require('../../models/client-profile-model');
const { logger } = require('../../config/logger');
const AppError = require('../../utils/appError');
const { z } = require('zod');
const basicInformationSchemas = require('../../validators/clientProfileSchemas/basicInformationSchema');
const preferencesSchemas = require('../../validators/clientProfileSchemas/preferencesSchema');
const { basicInformationUpdateSchema } = basicInformationSchemas;
const { preferencesUpdateSchema } = preferencesSchemas;
const {
  SUPPORT_CATEGORIES,
  PREFERRED_WORKER_GENDER,
  PREFERRED_AGE_GROUP,
} = require('../../validators/clientProfileSchemas/constants');
const { 
  contactPreferencesUpdateSchema,
  carePlanSummaryUpdateSchema 
} = require('../../validators/clientProfileSchemas/enterpriseFieldsSchema');

// ═══════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Track field changes and add to changeHistory
 * @param {Object} profile - Profile document
 * @param {Object} updates - Update object
 * @param {ObjectId} userId - User making changes
 * @returns {Array} Array of tracked changes
 */
function trackChanges(profile, updates, userId) {
  const changes = [];
  const updateKeys = Object.keys(updates);
  
  updateKeys.forEach(key => {
    const oldValue = profile.get(key);
    const newValue = updates[key];
    
    // Only track if value actually changed
    if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
      changes.push({
        field: key,
        oldValue: oldValue,
        newValue: newValue,
        changedBy: userId,
        changedAt: new Date(),
        changeType: 'update',
      });
    }
  });
  
  return changes;
}

/**
 * Apply updates to profile with change tracking
 * @param {Object} profile - Profile document
 * @param {Object} updates - Update object
 * @param {ObjectId} userId - User making changes
 */
function applyUpdates(profile, updates, userId) {
  const changes = trackChanges(profile, updates, userId);
  
  // Apply updates
  Object.keys(updates).forEach(key => {
    profile.set(key, updates[key]);
  });
  
  // Add to changeHistory if there are changes
  if (changes.length > 0) {
    if (!profile.changeHistory) {
      profile.changeHistory = [];
    }
    profile.changeHistory.push(...changes);
    
    // Keep only last 100 changes
    if (profile.changeHistory.length > 100) {
      profile.changeHistory = profile.changeHistory.slice(-100);
    }
    
    // Update audit fields
    profile.lastModifiedBy = userId;
    profile.lastModifiedAt = new Date();
  }
  
  return changes;
}

// ═══════════════════════════════════════════════════════════════════════════════
// BASIC INFORMATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/client/profile/basic
 * Get basic information only (optimized query)
 */
exports.getBasicInfo = async (req, res, next) => {
  try {
    const userId = req.user._id;
    
    const profile = await ClientProfile.findOne({ user: userId })
      .select('accountType organizationName abn ndisNumber address emergencyContact')
      .lean();
    
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    res.status(200).json({
      success: true,
      data: {
        accountType: profile.accountType,
        organizationName: profile.organizationName,
        abn: profile.abn,
        ndisNumber: profile.ndisNumber,
        address: profile.address,
        emergencyContact: profile.emergencyContact,
      },
    });
  } catch (error) {
    logger.error('Error fetching basic info', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * PATCH /api/client/profile/basic
 * Update basic information (partial update)
 * 
 * Industry-Standard Field-Level Edit Permissions:
 * 
 * RESTRICTED (locked after verification - critical business/legal identifiers):
 * - accountType: Cannot change from individual to organization after verification (compliance)
 * - organizationName: Legal entity name cannot change after verification (business registration)
 * - abn: Australian Business Number cannot change (legal identifier tied to business registration)
 * 
 * ALWAYS EDITABLE (can be updated at any time - operational/contact information):
 * - ndisNumber: NDIS participant numbers can change (new plans, updates)
 * - address: People move, addresses change (operational necessity)
 * - emergencyContact: Emergency contacts change over time (safety requirement)
 * 
 * Rationale:
 * - Core business identifiers (ABN, account type) are tied to legal/business registration
 * - Contact and operational information must remain flexible for real-world changes
 * - All changes are tracked in audit trail for compliance
 * - This approach balances compliance needs with operational flexibility
 */
exports.updateBasicInfo = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const updates = req.body;
    
    // Validate updates
    const validated = basicInformationUpdateSchema.parse(updates);
    
    // Get profile
    const profile = await ClientProfile.findOne({ user: userId });
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    // Industry-standard field categorization
    // RESTRICTED: Critical business/legal identifiers (locked after verification)
    const restrictedFields = ['accountType', 'organizationName', 'abn'];
    
    // ALWAYS EDITABLE: Operational/contact information (editable at any status)
    const alwaysEditableFields = ['ndisNumber', 'address', 'emergencyContact'];
    
    // Separate updates into always editable and restricted
    const alwaysEditableUpdates = {};
    const restrictedUpdates = {};
    const unknownFields = [];
    
    Object.keys(validated).forEach(key => {
      if (alwaysEditableFields.includes(key)) {
        alwaysEditableUpdates[key] = validated[key];
      } else if (restrictedFields.includes(key)) {
        restrictedUpdates[key] = validated[key];
      } else {
        // Track unknown fields (shouldn't happen with proper validation, but good for debugging)
        unknownFields.push(key);
      }
    });
    
    // If only always-editable fields are being updated, allow it regardless of status
    const hasRestrictedUpdates = Object.keys(restrictedUpdates).length > 0;
    const hasAlwaysEditableUpdates = Object.keys(alwaysEditableUpdates).length > 0;
    
    // If no updates at all, return early
    if (!hasRestrictedUpdates && !hasAlwaysEditableUpdates) {
      return res.status(400).json({
        success: false,
        message: 'No valid fields to update',
      });
    }
    
    // Check if any restricted fields are being updated
    if (hasRestrictedUpdates) {
      // Check if profile is editable for restricted fields
      const editableStatuses = ['draft', 'unverified', 'rejected'];
      if (!editableStatuses.includes(profile.status)) {
        // Build helpful error message
        const restrictedFieldNames = Object.keys(restrictedUpdates).map(field => {
          const labels = {
            accountType: 'Account Type',
            organizationName: 'Organization Name',
            abn: 'ABN'
          };
          return labels[field] || field;
        }).join(', ');
        
        return res.status(403).json({
          success: false,
          message: `Cannot update ${restrictedFieldNames} while profile is ${profile.status}. These fields are locked after verification for compliance reasons. However, you can still update your address, NDIS number, and emergency contact at any time.`,
          code: 'RESTRICTED_EDIT',
          currentStatus: profile.status,
          restrictedFieldsAttempted: Object.keys(restrictedUpdates),
          allowedStatuses: editableStatuses,
          alwaysEditableFields: alwaysEditableFields,
          restrictedFields: restrictedFields,
          // If there are also always-editable updates, suggest partial update
          suggestion: hasAlwaysEditableUpdates 
            ? 'You can update the allowed fields separately. Remove the restricted fields from your request and try again.'
            : null,
        });
      }
    }
    
    // Merge all updates (both always-editable and restricted if allowed)
    const allUpdates = { ...alwaysEditableUpdates, ...restrictedUpdates };
    
    // Track and apply changes
    const changes = applyUpdates(profile, allUpdates, userId);
    
    // Save (pre-save hook handles completeness, searchText, etc.)
    await profile.save();
    
    // Return only updated fields
    const response = {};
    Object.keys(allUpdates).forEach(key => {
      response[key] = profile.get(key);
    });
    
    logger.info('Basic info updated', {
      userId,
      profileId: profile._id,
      fieldsUpdated: Object.keys(allUpdates),
      restrictedFieldsUpdated: Object.keys(restrictedUpdates),
      alwaysEditableFieldsUpdated: Object.keys(alwaysEditableUpdates),
      changesCount: changes.length,
      profileStatus: profile.status,
    });
    
    // Build success message
    let successMessage = 'Basic information updated successfully';
    if (hasRestrictedUpdates && hasAlwaysEditableUpdates) {
      successMessage = 'Profile updated successfully. Both restricted and operational fields were updated.';
    } else if (hasAlwaysEditableUpdates && !hasRestrictedUpdates) {
      successMessage = 'Operational information updated successfully.';
    }
    
    res.status(200).json({
      success: true,
      data: response,
      changes: changes.length,
      message: successMessage,
      fieldsUpdated: {
        restricted: Object.keys(restrictedUpdates),
        alwaysEditable: Object.keys(alwaysEditableUpdates),
      },
    });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: error.errors,
      });
    }
    
    logger.error('Error updating basic info', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// PREFERENCES
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/client/profile/preferences
 * Get preferences only (optimized query)
 */
exports.getPreferences = async (req, res, next) => {
  try {
    const userId = req.user._id;
    
    const profile = await ClientProfile.findOne({ user: userId })
      .select('preferences')
      .lean();
    
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    res.status(200).json({
      success: true,
      data: {
        preferences: profile.preferences,
      },
    });
  } catch (error) {
    logger.error('Error fetching preferences', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * PATCH /api/client/profile/preferences
 * Update preferences (partial update)
 * 
 * Field-level edit permissions:
 * - All preference fields can be edited regardless of status
 * - Preferences are considered non-critical and can be updated anytime
 * 
 * Accepts flat structure: { supportCategories, serviceRegions, workerPreferences, ... }
 * or nested structure: { preferences: { supportCategories, ... } }
 */
exports.updatePreferences = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const updates = req.body;
    
    // PRODUCTION-READY: Check account type - Organizations cannot set preferences
    // Fetch full profile (we'll need it later for updating preferences)
    const profileDoc = await ClientProfile.findOne({ user: userId });
    if (!profileDoc) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found. Please complete your onboarding first.',
        code: 'PROFILE_NOT_FOUND'
      });
    }
    
    // Validate account type - Organizations cannot set preferences
    if (profileDoc.accountType !== 'individual') {
      logger.warn('Attempt to update preferences for organization account', {
        userId,
        profileId: profileDoc._id,
        accountType: profileDoc.accountType,
      });

      return res.status(400).json({
        success: false,
        message: 'Organizations cannot set profile preferences. Each job must have unique requirements.',
        code: 'PREFERENCES_NOT_APPLICABLE',
        accountType: profileDoc.accountType
      });
    }
    
    // Normalize input: handle both flat and nested structures
    let normalizedUpdates = updates;
    if (updates.preferences && typeof updates.preferences === 'object') {
      // If nested structure provided, extract it
      normalizedUpdates = updates.preferences;
    }
    
    // Validate updates - create a flat schema for validation
    const flatPreferencesSchema = z.object({
      supportCategories: z.array(z.enum(SUPPORT_CATEGORIES)).optional(),
      serviceRegions: z.array(z.string().min(1, 'Service region cannot be empty')).optional(),
      specialRequirements: z.string().trim().optional(),
      workerPreferences: z.object({
        preferredGender: z.enum(PREFERRED_WORKER_GENDER).optional(),
        preferredAgeGroup: z.enum(PREFERRED_AGE_GROUP).optional(),
        preferredExperienceAreas: z.array(z.string().min(1)).optional(),
        notes: z.string().trim().optional(),
      }).optional(),
      culturalPreferences: z.object({
        dietaryRequirements: z.object({
          restrictions: z.array(z.enum([
            'vegetarian', 'vegan', 'halal', 'kosher', 'gluten_free',
            'dairy_free', 'diabetic', 'low_sodium', 'no_seafood',
            'allergies', 'other'
          ])).optional(),
          allergyDetails: z.string().trim().optional(),
          notes: z.string().trim().optional(),
        }).optional(),
        religiousConsiderations: z.object({
          faith: z.preprocess((value) => {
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
          }, z.array(z.string().trim()).optional()),
          observances: z.array(z.string().trim()).optional(),
          genderSensitivity: z.boolean().optional(),
          notes: z.string().trim().optional(),
        }).optional(),
        lifestyleNotes: z.object({
          habits: z.array(z.string().trim()).optional(),
          interests: z.array(z.string().trim()).optional(),
          values: z.array(z.string().trim()).optional(),
          notes: z.string().trim().optional(),
        }).optional(),
      }).optional(),
      availability: z.array(z.object({
        day: z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
        timeSlots: z.array(z.enum(['morning', 'afternoon', 'evening'])),
      })).optional(),
      serviceDelivery: z.object({
        inPerson: z.boolean().optional(),
        remote: z.boolean().optional(),
        preferredStartDate: z.union([
          z.string().transform((val) => {
            if (!val) return undefined;
            const date = new Date(val);
            if (isNaN(date.getTime())) throw new Error('Invalid date format');
            return date;
          }),
          z.date(),
        ]).optional(),
        sessionDurationMins: z.number().int().positive().optional(),
      }).optional(),
    }).refine(
      (data) => {
        // At least one field must be provided
        return Object.keys(data).length > 0;
      },
      { message: 'At least one preference field must be provided' }
    );
    
    const validated = flatPreferencesSchema.parse(normalizedUpdates);
    
    // Preferences can always be edited (non-critical fields)
    // No status restriction for preferences
    
    // Merge preferences (handle nested updates)
    const currentPrefs = profileDoc.preferences || {};
    const updatedPrefs = {
      ...currentPrefs,
      ...validated,
    };
    
    // Deep merge nested objects
    if (validated.workerPreferences) {
      updatedPrefs.workerPreferences = {
        ...(currentPrefs.workerPreferences || {}),
        ...validated.workerPreferences,
      };
    }
    
    if (validated.culturalPreferences) {
      updatedPrefs.culturalPreferences = {
        ...(currentPrefs.culturalPreferences || {}),
        ...validated.culturalPreferences,
      };
      // Deep merge nested cultural preference objects
      if (validated.culturalPreferences.dietaryRequirements) {
        updatedPrefs.culturalPreferences.dietaryRequirements = {
          ...(currentPrefs.culturalPreferences?.dietaryRequirements || {}),
          ...validated.culturalPreferences.dietaryRequirements,
        };
      }
      if (validated.culturalPreferences.religiousConsiderations) {
        updatedPrefs.culturalPreferences.religiousConsiderations = {
          ...(currentPrefs.culturalPreferences?.religiousConsiderations || {}),
          ...validated.culturalPreferences.religiousConsiderations,
        };
      }
      if (validated.culturalPreferences.lifestyleNotes) {
        updatedPrefs.culturalPreferences.lifestyleNotes = {
          ...(currentPrefs.culturalPreferences?.lifestyleNotes || {}),
          ...validated.culturalPreferences.lifestyleNotes,
        };
      }
    }
    
    if (validated.availability) {
      updatedPrefs.availability = validated.availability;
    }
    
    if (validated.serviceDelivery) {
      updatedPrefs.serviceDelivery = {
        ...(currentPrefs.serviceDelivery || {}),
        ...validated.serviceDelivery,
      };
      // Ensure preferredStartDate is a Date object if provided
      if (validated.serviceDelivery.preferredStartDate) {
        updatedPrefs.serviceDelivery.preferredStartDate = validated.serviceDelivery.preferredStartDate instanceof Date 
          ? validated.serviceDelivery.preferredStartDate 
          : new Date(validated.serviceDelivery.preferredStartDate);
      }
    }
    
    // Track changes with field-level granularity
    const changes = [];
    const changedFields = [];
    
    Object.keys(validated).forEach(key => {
      const oldValue = currentPrefs[key];
      const newValue = updatedPrefs[key];
      
      // Compare values (handle arrays and nested objects specially)
      let hasChanged = false;
      if (key === 'availability') {
        // Deep compare availability arrays
        hasChanged = JSON.stringify(oldValue || []) !== JSON.stringify(newValue || []);
      } else if (key === 'culturalPreferences') {
        // Deep compare nested cultural preferences
        hasChanged = JSON.stringify(oldValue || {}) !== JSON.stringify(newValue || {});
      } else if (key === 'serviceDelivery' && validated.serviceDelivery?.preferredStartDate) {
        // Compare dates properly
        const oldDate = oldValue?.preferredStartDate ? new Date(oldValue.preferredStartDate).getTime() : null;
        const newDate = newValue?.preferredStartDate ? new Date(newValue.preferredStartDate).getTime() : null;
        hasChanged = oldDate !== newDate || JSON.stringify(oldValue) !== JSON.stringify(newValue);
      } else {
        hasChanged = JSON.stringify(oldValue) !== JSON.stringify(newValue);
      }
      
      if (hasChanged) {
        changedFields.push(key);
        changes.push({
          field: `preferences.${key}`,
          oldValue: oldValue,
          newValue: newValue,
          changedBy: userId,
          changedAt: new Date(),
          changeType: 'update',
        });
      }
    });
    
    // Only proceed if there are actual changes
    if (changes.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          preferences: profileDoc.preferences,
        },
        changes: 0,
        message: 'No changes detected. Your preferences are already up to date.',
      });
    }
    
    // Apply updates
    profileDoc.preferences = updatedPrefs;
    
    // Add to changeHistory
    if (!profileDoc.changeHistory) {
      profileDoc.changeHistory = [];
    }
    profileDoc.changeHistory.push(...changes);
    
    // Keep only last 100 changes
    if (profileDoc.changeHistory.length > 100) {
      profileDoc.changeHistory = profileDoc.changeHistory.slice(-100);
    }
    
    profileDoc.lastModifiedBy = userId;
    profileDoc.lastModifiedAt = new Date();
    
    // Save
    await profileDoc.save();
    
    logger.info('Preferences updated successfully', {
      userId,
      profileId: profileDoc._id,
      fieldsUpdated: changedFields,
      changesCount: changes.length,
    });
    
    res.status(200).json({
      success: true,
      data: {
        preferences: profileDoc.preferences,
      },
      changes: changes.length,
      fieldsUpdated: changedFields,
      message: 'Preferences updated successfully',
    });
  } catch (error) {
    if (error.name === 'ZodError') {
      // Format Zod errors for better user experience
      const formattedErrors = error.errors.map(err => ({
        field: err.path.join('.'),
        message: err.message,
        code: err.code,
      }));
      
      // Create user-friendly error message
      const errorMessages = formattedErrors.map(err => {
        const fieldName = err.field.split('.').pop();
        const friendlyName = fieldName
          .replace(/([A-Z])/g, ' $1')
          .replace(/^./, str => str.toUpperCase())
          .trim();
        return `${friendlyName}: ${err.message}`;
      });
      
      return res.status(400).json({
        success: false,
        message: errorMessages.length === 1 
          ? errorMessages[0] 
          : 'Please fix the following validation errors',
        errors: formattedErrors,
        code: 'VALIDATION_ERROR',
      });
    }
    
    logger.error('Error updating preferences', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
      requestBody: req.body,
    });
    
    next(error);
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// CARE PLAN SUMMARY
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/client/profile/care-plan
 * Get care plan summary only (optimized query)
 */
exports.getCarePlan = async (req, res, next) => {
  try {
    const userId = req.user._id;
    
    const profile = await ClientProfile.findOne({ user: userId })
      .select('carePlanSummary')
      .lean();
    
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found. Please complete your profile setup first.',
        code: 'PROFILE_NOT_FOUND',
      });
    }
    
    // Calculate remaining budget if both values exist
    const carePlan = profile.carePlanSummary || null;
    if (carePlan && carePlan.totalBudget !== undefined && carePlan.usedBudget !== undefined) {
      carePlan.remainingBudget = carePlan.totalBudget - carePlan.usedBudget;
    }
    
    res.status(200).json({
      success: true,
      data: {
        carePlanSummary: carePlan,
      },
    });
  } catch (error) {
    logger.error('Error fetching care plan', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * PATCH /api/client/profile/care-plan
 * Update care plan summary (partial update)
 * 
 * Field-level edit permissions:
 * - All care plan fields can be edited regardless of status
 * - Care plan is considered operational data and can be updated anytime
 * 
 * Accepts flat structure: { planStartDate, planEndDate, totalBudget, goals, ... }
 * or nested structure: { carePlanSummary: { planStartDate, ... } }
 */
exports.updateCarePlan = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const updates = req.body;
    
    // Normalize input: handle both flat and nested structures
    let normalizedUpdates = updates;
    if (updates.carePlanSummary && typeof updates.carePlanSummary === 'object') {
      // If nested structure provided, extract it
      normalizedUpdates = updates.carePlanSummary;
    }
    
    // Validate updates - create a flat schema for validation
    const flatCarePlanSchema = z.object({
      planStartDate: z.union([
        z.string().transform((val) => {
          if (!val) return undefined;
          const date = new Date(val);
          if (isNaN(date.getTime())) throw new Error('Invalid date format');
          return date;
        }),
        z.date(),
      ]).optional(),
      planEndDate: z.union([
        z.string().transform((val) => {
          if (!val) return undefined;
          const date = new Date(val);
          if (isNaN(date.getTime())) throw new Error('Invalid date format');
          return date;
        }),
        z.date(),
      ]).optional(),
      totalBudget: z.number().min(0, 'Total budget cannot be negative').optional(),
      usedBudget: z.number().min(0, 'Used budget cannot be negative').optional(),
      goals: z.array(z.string().trim().min(1, 'Goal cannot be empty')).optional(),
      notes: z.string().trim().optional(),
    }).refine(
      (data) => {
        // At least one field must be provided
        return Object.keys(data).length > 0;
      },
      { message: 'At least one care plan field must be provided' }
    ).refine(
      (data) => {
        // If planEndDate is provided, planStartDate should be before it
        if (data.planStartDate && data.planEndDate) {
          return data.planStartDate <= data.planEndDate;
        }
        return true;
      },
      {
        message: 'Plan end date must be after plan start date',
        path: ['planEndDate'],
      }
    ).refine(
      (data) => {
        // If usedBudget is provided, it should not exceed totalBudget
        if (data.totalBudget !== undefined && data.usedBudget !== undefined) {
          return data.usedBudget <= data.totalBudget;
        }
        return true;
      },
      {
        message: 'Used budget cannot exceed total budget',
        path: ['usedBudget'],
      }
    );
    
    const validated = flatCarePlanSchema.parse(normalizedUpdates);
    
    // Get profile
    const profile = await ClientProfile.findOne({ user: userId });
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found. Please complete your profile setup first.',
        code: 'PROFILE_NOT_FOUND',
      });
    }
    
    // Care plan can always be edited (operational data)
    // No status restriction for care plan
    
    // Merge care plan (handle nested updates)
    const currentPlan = profile.carePlanSummary || {};
    const updatedPlan = {
      ...currentPlan,
      ...validated,
      lastUpdated: new Date(),
    };
    
    // Ensure dates are Date objects
    if (validated.planStartDate) {
      updatedPlan.planStartDate = validated.planStartDate instanceof Date 
        ? validated.planStartDate 
        : new Date(validated.planStartDate);
    }
    if (validated.planEndDate) {
      updatedPlan.planEndDate = validated.planEndDate instanceof Date 
        ? validated.planEndDate 
        : new Date(validated.planEndDate);
    }
    
    // Track changes with field-level granularity
    const changes = [];
    const changedFields = [];
    
    Object.keys(validated).forEach(key => {
      const oldValue = currentPlan[key];
      const newValue = updatedPlan[key];
      
      // Compare values (handle dates specially)
      let hasChanged = false;
      if (key === 'planStartDate' || key === 'planEndDate') {
        const oldDate = oldValue ? new Date(oldValue).getTime() : null;
        const newDate = newValue ? new Date(newValue).getTime() : null;
        hasChanged = oldDate !== newDate;
      } else if (key === 'goals') {
        hasChanged = JSON.stringify(oldValue || []) !== JSON.stringify(newValue || []);
      } else {
        hasChanged = JSON.stringify(oldValue) !== JSON.stringify(newValue);
      }
      
      if (hasChanged) {
        changedFields.push(key);
        changes.push({
          field: `carePlanSummary.${key}`,
          oldValue: oldValue,
          newValue: newValue,
          changedBy: userId,
          changedAt: new Date(),
          changeType: 'update',
        });
      }
    });
    
    // Only proceed if there are actual changes
    if (changes.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          carePlanSummary: profile.carePlanSummary,
        },
        changes: 0,
        message: 'No changes detected. Your care plan is already up to date.',
      });
    }
    
    // Apply updates
    profile.carePlanSummary = updatedPlan;
    
    // Add to changeHistory
    if (!profile.changeHistory) {
      profile.changeHistory = [];
    }
    profile.changeHistory.push(...changes);
    
    // Keep only last 100 changes
    if (profile.changeHistory.length > 100) {
      profile.changeHistory = profile.changeHistory.slice(-100);
    }
    
    profile.lastModifiedBy = userId;
    profile.lastModifiedAt = new Date();
    
    // Save (pre-save hook calculates remainingBudget)
    await profile.save();
    
    // Calculate remaining budget for response
    const responsePlan = profile.carePlanSummary.toObject();
    if (responsePlan.totalBudget !== undefined && responsePlan.usedBudget !== undefined) {
      responsePlan.remainingBudget = responsePlan.totalBudget - responsePlan.usedBudget;
    }
    
    logger.info('Care plan updated successfully', {
      userId,
      profileId: profile._id,
      fieldsUpdated: changedFields,
      changesCount: changes.length,
    });
    
    res.status(200).json({
      success: true,
      data: {
        carePlanSummary: responsePlan,
      },
      changes: changes.length,
      fieldsUpdated: changedFields,
      message: 'Care plan updated successfully',
    });
  } catch (error) {
    if (error.name === 'ZodError') {
      // Format Zod errors for better user experience
      const formattedErrors = error.errors.map(err => ({
        field: err.path.join('.'),
        message: err.message,
        code: err.code,
      }));
      
      // Create user-friendly error message
      const errorMessages = formattedErrors.map(err => {
        const fieldName = err.field.split('.').pop();
        const friendlyName = fieldName
          .replace(/([A-Z])/g, ' $1')
          .replace(/^./, str => str.toUpperCase())
          .trim();
        return `${friendlyName}: ${err.message}`;
      });
      
      return res.status(400).json({
        success: false,
        message: errorMessages.length === 1 
          ? errorMessages[0] 
          : 'Please fix the following validation errors',
        errors: formattedErrors,
        code: 'VALIDATION_ERROR',
      });
    }
    
    logger.error('Error updating care plan', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
      requestBody: req.body,
    });
    
    next(error);
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// COMMUNICATION PREFERENCES
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/client/profile/communication
 * Get communication preferences only
 */
exports.getCommunication = async (req, res, next) => {
  try {
    const userId = req.user._id;
    
    const profile = await ClientProfile.findOne({ user: userId })
      .select('contactPreferences')
      .lean();
    
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    res.status(200).json({
      success: true,
      data: {
        contactPreferences: profile.contactPreferences || null,
      },
    });
  } catch (error) {
    logger.error('Error fetching communication preferences', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * PATCH /api/client/profile/communication
 * Update communication preferences (partial update)
 * 
 * Accepts flat structure: { preferredMethod, preferredLanguage, accessibilityNeeds, communicationNotes }
 * or nested structure: { contactPreferences: { preferredMethod, ... } }
 * 
 * Best Practice: Handles both formats for flexibility and backward compatibility
 */
exports.updateCommunication = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const updates = req.body;
    
    // Normalize input: handle both flat and nested structures (best practice)
    let normalizedUpdates = updates;
    if (updates.contactPreferences && typeof updates.contactPreferences === 'object') {
      // If nested structure provided, extract it
      normalizedUpdates = updates.contactPreferences;
    }
    
    // Validate updates - use the inner schema directly for flat structure
    const { contactPreferencesSchema } = require('../../validators/clientProfileSchemas/enterpriseFieldsSchema');
    const validated = contactPreferencesSchema.parse(normalizedUpdates);
    
    // Get profile
    const profile = await ClientProfile.findOne({ user: userId });
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    // Merge communication preferences (deep merge for nested objects/arrays)
    const currentPrefs = profile.contactPreferences || {};
    const updatedPrefs = {
      ...currentPrefs,
      ...validated,
    };
    
    // Ensure accessibilityNeeds is always an array (best practice)
    if (validated.accessibilityNeeds !== undefined) {
      updatedPrefs.accessibilityNeeds = Array.isArray(validated.accessibilityNeeds)
        ? validated.accessibilityNeeds.filter(need => need && typeof need === 'string' && need.trim())
        : [];
    }
    
    // Track changes with field-level granularity (best practice - matches preferences controller)
    const changes = [];
    const changedFields = [];
    
    Object.keys(validated).forEach(key => {
      const oldValue = currentPrefs[key];
      const newValue = updatedPrefs[key];
      
      // Compare values (handle arrays specially for proper comparison)
      let hasChanged = false;
      if (key === 'accessibilityNeeds') {
        // Deep compare arrays
        hasChanged = JSON.stringify(oldValue || []) !== JSON.stringify(newValue || []);
      } else {
        hasChanged = JSON.stringify(oldValue) !== JSON.stringify(newValue);
      }
      
      if (hasChanged) {
        changedFields.push(key);
        changes.push({
          field: `contactPreferences.${key}`,
          oldValue: oldValue,
          newValue: newValue,
          changedBy: userId,
          changedAt: new Date(),
          changeType: 'update',
        });
      }
    });
    
    // Only proceed if there are actual changes
    if (changes.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          contactPreferences: profile.contactPreferences,
        },
        changes: 0,
        message: 'No changes detected. Your communication preferences are already up to date.',
      });
    }
    
    // Apply updates
    profile.contactPreferences = updatedPrefs;
    
    // Add to changeHistory
    if (changes.length > 0) {
      if (!profile.changeHistory) {
        profile.changeHistory = [];
      }
      profile.changeHistory.push(...changes);
      
      if (profile.changeHistory.length > 100) {
        profile.changeHistory = profile.changeHistory.slice(-100);
      }
      
      profile.lastModifiedBy = userId;
      profile.lastModifiedAt = new Date();
    }
    
    // Save
    await profile.save();
    
    logger.info('Communication preferences updated successfully', {
      userId,
      profileId: profile._id,
      fieldsUpdated: changedFields,
      changesCount: changes.length,
    });
    
    res.status(200).json({
      success: true,
      data: {
        contactPreferences: profile.contactPreferences,
      },
      changes: changes.length,
      fieldsUpdated: changedFields,
      message: 'Communication preferences updated successfully',
    });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: error.errors,
      });
    }
    
    logger.error('Error updating communication preferences', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

