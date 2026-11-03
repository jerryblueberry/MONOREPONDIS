/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENT SETTINGS CONTROLLER
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Production-ready controller for managing client settings:
 * - Consents (GDPR/privacy compliance)
 * - Locale settings (timezone, currency, date format)
 * 
 * Features:
 * - PATCH support for partial updates
 * - Change tracking for audit trail
 * 
 * @module controllers/client-controllers/clientSettings
 */

const ClientProfile = require('../../models/client-profile-model');
const { logger } = require('../../config/logger');
const { 
  consentsUpdateSchema,
  localeSettingsUpdateSchema 
} = require('../../validators/clientProfileSchemas/enterpriseFieldsSchema');

// ═══════════════════════════════════════════════════════════════════════════════
// CONSENTS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/client/settings/consents
 * Get consents
 */
exports.getConsents = async (req, res, next) => {
  try {
    const userId = req.user._id;
    
    const profile = await ClientProfile.findOne({ user: userId })
      .select('consents')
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
        consents: profile.consents || {
          dataSharing: false,
          thirdPartyAccess: false,
          marketingEmails: false,
          analyticsTracking: true,
          consentVersion: '1.0',
          lastUpdated: new Date(),
        },
      },
    });
  } catch (error) {
    logger.error('Error fetching consents', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * PATCH /api/client/settings/consents
 * Update consents (partial update)
 */
exports.updateConsents = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const updates = req.body;
    
    // Validate updates
    const validated = consentsUpdateSchema.parse(updates);
    
    // Get profile
    const profile = await ClientProfile.findOne({ user: userId });
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    // Merge consents
    const currentConsents = profile.consents || {
      dataSharing: false,
      thirdPartyAccess: false,
      marketingEmails: false,
      analyticsTracking: true,
      consentVersion: '1.0',
      lastUpdated: new Date(),
    };
    
    const updatedConsents = {
      ...currentConsents,
      ...validated,
      lastUpdated: new Date(),
    };
    
    // Track changes
    const oldValue = JSON.stringify(currentConsents);
    const newValue = JSON.stringify(updatedConsents);
    const changes = [];
    
    if (oldValue !== newValue) {
      changes.push({
        field: 'consents',
        oldValue: currentConsents,
        newValue: updatedConsents,
        changedBy: userId,
        changedAt: new Date(),
        changeType: 'update',
      });
    }
    
    // Apply updates
    profile.consents = updatedConsents;
    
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
    
    logger.info('Consents updated', {
      userId,
      profileId: profile._id,
      changesCount: changes.length,
    });
    
    res.status(200).json({
      success: true,
      data: {
        consents: profile.consents,
      },
      changes: changes.length,
      message: 'Consents updated successfully',
    });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: error.errors,
      });
    }
    
    logger.error('Error updating consents', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// LOCALE SETTINGS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * GET /api/client/settings/locale
 * Get locale settings
 */
exports.getLocale = async (req, res, next) => {
  try {
    const userId = req.user._id;
    
    const profile = await ClientProfile.findOne({ user: userId })
      .select('localeSettings')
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
        localeSettings: profile.localeSettings || {
          timezone: 'Australia/Sydney',
          currency: 'AUD',
          locale: 'en-AU',
          dateFormat: 'DD/MM/YYYY',
        },
      },
    });
  } catch (error) {
    logger.error('Error fetching locale settings', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * PATCH /api/client/settings/locale
 * Update locale settings (partial update)
 */
exports.updateLocale = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const updates = req.body;
    
    // Validate updates
    const validated = localeSettingsUpdateSchema.parse(updates);
    
    // Get profile
    const profile = await ClientProfile.findOne({ user: userId });
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    // Merge locale settings
    const currentLocale = profile.localeSettings || {
      timezone: 'Australia/Sydney',
      currency: 'AUD',
      locale: 'en-AU',
      dateFormat: 'DD/MM/YYYY',
    };
    
    const updatedLocale = {
      ...currentLocale,
      ...validated,
    };
    
    // Track changes
    const oldValue = JSON.stringify(currentLocale);
    const newValue = JSON.stringify(updatedLocale);
    const changes = [];
    
    if (oldValue !== newValue) {
      changes.push({
        field: 'localeSettings',
        oldValue: currentLocale,
        newValue: updatedLocale,
        changedBy: userId,
        changedAt: new Date(),
        changeType: 'update',
      });
    }
    
    // Apply updates
    profile.localeSettings = updatedLocale;
    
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
    
    logger.info('Locale settings updated', {
      userId,
      profileId: profile._id,
      changesCount: changes.length,
    });
    
    res.status(200).json({
      success: true,
      data: {
        localeSettings: profile.localeSettings,
      },
      changes: changes.length,
      message: 'Locale settings updated successfully',
    });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: error.errors,
      });
    }
    
    logger.error('Error updating locale settings', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

