const ClientProfile = require('../models/client-profile-model');
const AppError = require('../utils/appError');
const { onboardingLogger } = require('../config/logger');

/**
 * Profile State Validation Middleware
 * Production-ready middleware for validating client profile state
 * Handles deletion checks, status validation, and edit permissions
 */

/**
 * Check if client profile exists and is not deleted
 * Used for endpoints that require an active profile
 */
exports.requireActiveProfile = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    
    if (!userId) {
      onboardingLogger.warn('requireActiveProfile - No user ID', {
        ip: req.ip,
        path: req.path,
        method: req.method,
      });
      return next(new AppError('Authentication required', 401));
    }

    // Fetch profile with deletion check
    const profile = await ClientProfile.findOne({ user: userId })
      .select('+isDeleted +deletedAt');

    // No profile found
    if (!profile) {
      onboardingLogger.info('requireActiveProfile - No profile found', {
        userId,
        path: req.path,
        method: req.method,
        isNewUser: true,
      });
      
      return res.status(404).json({
        status: 'error',
        message: 'No profile found. Please complete your onboarding first.',
        code: 'NO_PROFILE',
        isNewUser: true,
        action: 'redirect_to_onboarding'
      });
    }

    // Profile is deleted
    if (profile.isDeleted) {
      onboardingLogger.warn('requireActiveProfile - Profile deleted', {
        userId,
        profileId: profile._id,
        deletedAt: profile.deletedAt,
        path: req.path,
        method: req.method,
      });
      
      return res.status(403).json({
        status: 'error',
        message: 'Your profile has been deactivated. Please contact support for assistance.',
        code: 'PROFILE_DELETED',
        deletedAt: profile.deletedAt
      });
    }

    // Optional org context: members can act on an org profile they belong to.
    // Header: X-Org-Profile-Id  |  Query: orgProfileId
    const actingOrgId = req.headers['x-org-profile-id'] || req.query.orgProfileId;
    if (actingOrgId) {
      const orgProfile = await ClientProfile.findById(actingOrgId).select('+isDeleted +deletedAt');
      if (!orgProfile || orgProfile.isDeleted) {
        return res.status(404).json({
          status: 'error',
          message: 'Organisation profile not found',
          code: 'ORG_PROFILE_NOT_FOUND',
        });
      }
      const isOwner = String(orgProfile.user) === String(userId);
      const membership = (orgProfile.organizationMembers || []).find(
        (m) => String(m.user) === String(userId) && m.status === 'active',
      );
      if (!isOwner && !membership) {
        return res.status(403).json({
          status: 'error',
          message: 'You are not an active member of this organisation',
          code: 'ORG_ACCESS_DENIED',
        });
      }
      req.clientProfile = orgProfile;
      req.actingAsOrg = true;
      req.orgMember = membership || null;
      req.isOrgOwner = isOwner;
      return next();
    }

    // Attach profile to request for downstream use
    req.clientProfile = profile;
    req.actingAsOrg = false;
    req.isOrgOwner = true;
    req.orgMember = null;
    next();
  } catch (error) {
    onboardingLogger.error('requireActiveProfile - Error', {
      userId: req.user?._id,
      error: error.message,
      path: req.path,
      method: req.method,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * Require an org capability on the acting profile (owner always passes).
 * Usage: requireOrgPermission('canViewDocuments')
 * Permission keys: canEditProfile | canPostJobs | canManageWorkers | canViewDocuments | canManageTeam
 */
exports.requireOrgPermission = (permissionKey) => async (req, res, next) => {
  try {
    if (!req.clientProfile) {
      await new Promise((resolve, reject) => {
        exports.requireActiveProfile(req, res, (err) => (err ? reject(err) : resolve()));
      }).catch((err) => next(err));
      if (!req.clientProfile) return;
    }

    const userId = String(req.user._id);
    const profile = req.clientProfile;

    if (String(profile.user) === userId || req.isOrgOwner) {
      return next();
    }

    const member =
      req.orgMember
      || (profile.organizationMembers || []).find(
        (m) => String(m.user) === userId && m.status === 'active',
      );

    if (!member) {
      return res.status(403).json({
        status: 'error',
        message: 'Organisation membership required',
        code: 'ORG_MEMBERSHIP_REQUIRED',
      });
    }

    if (permissionKey && member.permissions?.[permissionKey] !== true) {
      return res.status(403).json({
        status: 'error',
        message: `Missing permission: ${permissionKey}`,
        code: 'ORG_PERMISSION_DENIED',
        permission: permissionKey,
      });
    }

    req.orgMember = member;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Check if profile can be edited based on current status
 * Editable statuses: draft, unverified, rejected
 * View-only statuses: submitted, verified, active
 */
exports.requireEditableProfile = async (req, res, next) => {
  try {
    // First check if profile exists and is not deleted
    await exports.requireActiveProfile(req, res, async (err) => {
      if (err) return next(err);
      
      const profile = req.clientProfile;
      const editableStatuses = ['draft', 'unverified', 'rejected'];
      
      if (!editableStatuses.includes(profile.status)) {
        return res.status(403).json({
          status: 'error',
          message: `Profile is currently ${profile.status}. Edits are restricted during review or after activation.`,
          code: 'RESTRICTED_EDIT',
          currentStatus: profile.status,
          allowedStatuses: editableStatuses
        });
      }
      
      next();
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Validate step parameter for onboarding steps
 * Ensures step is within valid range (1-2)
 */
exports.validateStepParameter = (req, res, next) => {
  const stepParam = parseInt(req.params.step, 10);
  
  if (isNaN(stepParam) || stepParam < 1 || stepParam > 2) {
    return next(new AppError('Invalid step parameter. Must be between 1 and 2', 400));
  }
  
  req.validatedStep = stepParam;
  next();
};

/**
 * Check if profile is complete before allowing submission
 * Used for manual profile submission endpoint
 */
exports.requireCompleteProfile = async (req, res, next) => {
  try {
    const profile = req.clientProfile;
    
    if (!profile) {
      return next(new AppError('Profile not found', 404));
    }
    
    const completeness = profile.profileCompleteness?.percentage || 0;
    
    if (completeness < 100) {
      const missingSteps = Object.entries(profile.profileCompleteness?.completedSteps || {})
        .filter(([_, completed]) => !completed)
        .map(([step]) => step);
      
      return res.status(400).json({
        status: 'error',
        message: 'Profile must be 100% complete before submission',
        code: 'INCOMPLETE_PROFILE',
        completeness,
        missingSteps
      });
    }
    
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Validate status transition
 * Used by admins when changing profile status
 */
exports.validateStatusTransition = (req, res, next) => {
  const { status } = req.body;
  const validStatuses = ['draft', 'unverified', 'submitted', 'verified', 'rejected', 'active'];
  
  if (!status) {
    return next(new AppError('Status is required', 400));
  }
  
  if (!validStatuses.includes(status)) {
    return next(new AppError(`Invalid status. Must be one of: ${validStatuses.join(', ')}`, 400));
  }
  
  // Rejection requires a reason
  if (status === 'rejected' && !req.body.rejectionReason) {
    return next(new AppError('rejectionReason is required when status is rejected', 400));
  }
  
  next();
};

/**
 * Rate limiting middleware for profile updates
 * Prevents excessive profile update requests
 */
const updateAttempts = new Map();
const RATE_LIMIT_WINDOW = 60000; // 1 minute
const MAX_UPDATES_PER_WINDOW = 20; // Max 20 updates per minute

exports.rateLimitProfileUpdates = (req, res, next) => {
  const userId = req.user?._id?.toString();
  
  if (!userId) {
    return next(new AppError('Authentication required', 401));
  }
  
  const now = Date.now();
  const userAttempts = updateAttempts.get(userId) || { count: 0, resetTime: now + RATE_LIMIT_WINDOW };
  
  // Reset if window has passed
  if (now > userAttempts.resetTime) {
    userAttempts.count = 0;
    userAttempts.resetTime = now + RATE_LIMIT_WINDOW;
  }
  
  // Check if limit exceeded
  if (userAttempts.count >= MAX_UPDATES_PER_WINDOW) {
    return res.status(429).json({
      status: 'error',
      message: 'Too many profile update requests. Please try again later.',
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfter: Math.ceil((userAttempts.resetTime - now) / 1000)
    });
  }
  
  // Increment counter
  userAttempts.count++;
  updateAttempts.set(userId, userAttempts);
  
  next();
};

/**
 * Cleanup old rate limit entries periodically (prevent memory leak)
 */
setInterval(() => {
  const now = Date.now();
  for (const [userId, data] of updateAttempts.entries()) {
    if (now > data.resetTime) {
      updateAttempts.delete(userId);
    }
  }
}, RATE_LIMIT_WINDOW);

module.exports = exports;
