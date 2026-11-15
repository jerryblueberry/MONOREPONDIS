/**
 * Client settings: consents, locale, notifications, general summary.
 * Writes changeHistory + AuditLog (subjectUserId) for admin activity feeds.
 */

const ClientProfile = require('../../models/client-profile-model');
const { logger } = require('../../config/logger');
const clientAuditService = require('../../services/clientAuditService');
const {
  consentsUpdateSchema,
  localeSettingsUpdateSchema,
  notificationPreferencesUpdateSchema,
  consentsSchema,
  localeSettingsSchema,
  notificationPreferencesSchema,
} = require('../../validators/clientProfileSchemas/enterpriseFieldsSchema');

const DEFAULT_CONSENTS = {
  dataSharing: false,
  marketingEmails: false,
  analyticsTracking: true,
  consentVersion: '1.0',
  lastUpdated: new Date(),
};

const DEFAULT_LOCALE = {
  timezone: 'Australia/Sydney',
  currency: 'AUD',
  locale: 'en-AU',
  dateFormat: 'DD/MM/YYYY',
};

const DEFAULT_NOTIFICATIONS = {
  email: {
    sessionReminders: true,
    timesheetUpdates: true,
    progressNoteUpdates: true,
    matchingAlerts: true,
    documentAlerts: true,
    billingAlerts: true,
    marketing: false,
  },
  sms: {
    sessionReminders: false,
    urgentAlerts: true,
  },
  inApp: {
    enabled: true,
  },
  quietHours: {
    enabled: false,
    start: '21:00',
    end: '07:00',
  },
  updatedAt: new Date(),
};

const deepMerge = (base, patch) => {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return patch;
  const out = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (value && typeof value === 'object' && !Array.isArray(value) && value instanceof Date === false) {
      out[key] = deepMerge(base?.[key] && typeof base[key] === 'object' ? base[key] : {}, value);
    } else if (value !== undefined) {
      out[key] = value;
    }
  }
  return out;
};

const toPlain = (value) => {
  if (!value) return value;
  if (typeof value.toObject === 'function') return value.toObject();
  return JSON.parse(JSON.stringify(value));
};

const pushChangeHistory = (profile, userId, field, oldValue, newValue) => {
  if (JSON.stringify(oldValue) === JSON.stringify(newValue)) return false;
  if (!profile.changeHistory) profile.changeHistory = [];
  profile.changeHistory.push({
    field,
    oldValue,
    newValue,
    changedBy: userId,
    changedAt: new Date(),
    changeType: 'update',
  });
  if (profile.changeHistory.length > 100) {
    profile.changeHistory = profile.changeHistory.slice(-100);
  }
  profile.lastModifiedBy = userId;
  profile.lastModifiedAt = new Date();
  return true;
};

const auditSettingsUpdate = async (profile, userId, section, before, after) => {
  await clientAuditService.logProfileUpdate(
    profile._id,
    userId,
    {
      source: 'client_settings',
      section,
      before,
      after,
    },
    `Client settings: ${section} updated`,
  );
};

const unwrapPatch = (body, nestedKey, nestedSchema, flatSchema) => {
  if (body && body[nestedKey] != null && typeof body[nestedKey] === 'object') {
    const parsed = nestedSchema.parse(body);
    return parsed[nestedKey] || {};
  }
  return flatSchema.parse(body || {}) || {};
};

const findProfileOr404 = async (userId, res) => {
  const profile = await ClientProfile.findOne({ user: userId });
  if (!profile) {
    res.status(404).json({ success: false, message: 'Profile not found' });
    return null;
  }
  return profile;
};

/**
 * GET /api/v1/client/settings/general
 * Account + settings summary for the General settings page.
 */
exports.getGeneral = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = req.user;
    const account = {
      firstName: user.firstName || null,
      lastName: user.lastName || null,
      email: user.email || null,
      phone: user.phone || null,
      role: user.role || 'client',
      isVerified: Boolean(user.isVerified),
    };

    const profile = await ClientProfile.findOne({ user: userId })
      .select(
        'accountType organizationName status localeSettings consents notificationPreferences contactPreferences profileCompleteness engagementMetrics lastModifiedAt isDeleted',
      )
      .lean();

    // Signed-in clients can open General before onboarding creates a ClientProfile.
    if (!profile || profile.isDeleted) {
      logger.info('General settings served without client profile', {
        userId: String(userId),
        hasProfile: Boolean(profile),
        deleted: Boolean(profile?.isDeleted),
      });
      return res.status(200).json({
        success: true,
        data: {
          hasProfile: false,
          needsOnboarding: true,
          account,
          profile: null,
          localeSettings: { ...DEFAULT_LOCALE },
          consents: { ...DEFAULT_CONSENTS },
          notificationPreferences: { ...DEFAULT_NOTIFICATIONS },
          contactPreferences: null,
        },
      });
    }

    res.status(200).json({
      success: true,
      data: {
        hasProfile: true,
        needsOnboarding: false,
        account,
        profile: {
          accountType: profile.accountType,
          organizationName: profile.organizationName || null,
          status: profile.status,
          completeness: profile.profileCompleteness?.percentage ?? null,
          lastModifiedAt: profile.lastModifiedAt || null,
          lastLogin: profile.engagementMetrics?.lastLogin || null,
        },
        localeSettings: { ...DEFAULT_LOCALE, ...(profile.localeSettings || {}) },
        consents: { ...DEFAULT_CONSENTS, ...(profile.consents || {}) },
        notificationPreferences: deepMerge(
          DEFAULT_NOTIFICATIONS,
          toPlain(profile.notificationPreferences) || {},
        ),
        contactPreferences: profile.contactPreferences || null,
      },
    });
  } catch (error) {
    logger.error('Error fetching general settings', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

exports.getConsents = async (req, res, next) => {
  try {
    const profile = await ClientProfile.findOne({ user: req.user._id }).select('consents').lean();
    if (!profile) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }
    res.status(200).json({
      success: true,
      data: { consents: { ...DEFAULT_CONSENTS, ...(profile.consents || {}) } },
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

exports.updateConsents = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const patch = unwrapPatch(req.body, 'consents', consentsUpdateSchema, consentsSchema);
    const profile = await findProfileOr404(userId, res);
    if (!profile) return;

    const current = { ...DEFAULT_CONSENTS, ...toPlain(profile.consents) };
    const updated = {
      ...current,
      ...patch,
      lastUpdated: new Date(),
    };

    const changed = pushChangeHistory(profile, userId, 'consents', current, updated);
    profile.consents = updated;

    if (typeof patch.marketingEmails === 'boolean') {
      const prefs = deepMerge(DEFAULT_NOTIFICATIONS, toPlain(profile.notificationPreferences) || {});
      prefs.email = { ...prefs.email, marketing: patch.marketingEmails };
      prefs.updatedAt = new Date();
      profile.notificationPreferences = prefs;
    }

    await profile.save();

    if (changed) {
      await auditSettingsUpdate(profile, userId, 'consents', current, updated);
    }

    logger.info('Consents updated', {
      userId: String(userId),
      profileId: String(profile._id),
      changed,
    });

    res.status(200).json({
      success: true,
      data: { consents: profile.consents },
      changes: changed ? 1 : 0,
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

exports.getLocale = async (req, res, next) => {
  try {
    const profile = await ClientProfile.findOne({ user: req.user._id })
      .select('localeSettings')
      .lean();
    if (!profile) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }
    res.status(200).json({
      success: true,
      data: { localeSettings: { ...DEFAULT_LOCALE, ...(profile.localeSettings || {}) } },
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

exports.updateLocale = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const patch = unwrapPatch(
      req.body,
      'localeSettings',
      localeSettingsUpdateSchema,
      localeSettingsSchema,
    );
    const profile = await findProfileOr404(userId, res);
    if (!profile) return;

    const current = { ...DEFAULT_LOCALE, ...toPlain(profile.localeSettings) };
    const updated = { ...current, ...patch };
    const changed = pushChangeHistory(profile, userId, 'localeSettings', current, updated);
    profile.localeSettings = updated;
    await profile.save();

    if (changed) {
      await auditSettingsUpdate(profile, userId, 'locale', current, updated);
    }

    logger.info('Locale settings updated', {
      userId: String(userId),
      profileId: String(profile._id),
      changed,
      locale: updated.locale,
      timezone: updated.timezone,
    });

    res.status(200).json({
      success: true,
      data: { localeSettings: profile.localeSettings },
      changes: changed ? 1 : 0,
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

exports.getNotifications = async (req, res, next) => {
  try {
    const profile = await ClientProfile.findOne({ user: req.user._id })
      .select('notificationPreferences consents')
      .lean();
    if (!profile) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }

    const prefs = deepMerge(
      DEFAULT_NOTIFICATIONS,
      toPlain(profile.notificationPreferences) || {},
    );
    if (profile.consents?.marketingEmails != null) {
      prefs.email = { ...prefs.email, marketing: Boolean(profile.consents.marketingEmails) };
    }

    res.status(200).json({
      success: true,
      data: { notificationPreferences: prefs },
    });
  } catch (error) {
    logger.error('Error fetching notification preferences', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

exports.updateNotifications = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const patch = unwrapPatch(
      req.body,
      'notificationPreferences',
      notificationPreferencesUpdateSchema,
      notificationPreferencesSchema,
    );
    const profile = await findProfileOr404(userId, res);
    if (!profile) return;

    const current = deepMerge(
      DEFAULT_NOTIFICATIONS,
      toPlain(profile.notificationPreferences) || {},
    );
    const updated = deepMerge(current, patch);
    updated.updatedAt = new Date();

    const changed = pushChangeHistory(
      profile,
      userId,
      'notificationPreferences',
      current,
      updated,
    );
    profile.notificationPreferences = updated;

    if (typeof patch.email?.marketing === 'boolean') {
      const consents = { ...DEFAULT_CONSENTS, ...toPlain(profile.consents) };
      consents.marketingEmails = patch.email.marketing;
      consents.lastUpdated = new Date();
      profile.consents = consents;
    }

    await profile.save();

    if (changed) {
      await auditSettingsUpdate(profile, userId, 'notifications', current, updated);
    }

    logger.info('Notification preferences updated', {
      userId: String(userId),
      profileId: String(profile._id),
      changed,
    });

    res.status(200).json({
      success: true,
      data: { notificationPreferences: profile.notificationPreferences },
      changes: changed ? 1 : 0,
      message: 'Notification preferences updated successfully',
    });
  } catch (error) {
    if (error.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: error.errors,
      });
    }
    logger.error('Error updating notification preferences', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};
