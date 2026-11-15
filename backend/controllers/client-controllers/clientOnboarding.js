/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENT ONBOARDING CONTROLLER
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Enterprise-grade client onboarding controller with:
 * - Comprehensive Winston logging for monitoring and debugging
 * - Audit trail integration for compliance and oversight
 * - Minimal onboarding flow with progressive completion
 * - Smart validation based on account type (individual vs organization)
 * - Automatic profile submission when 100% complete
 * - Soft delete support with restoration capability
 * 
 * @module controllers/client-onboarding
 */

const AuthService = require('../../services/authService');
const AppError = require('../../utils/appError');
const authController = require('../auth-controller');
const ClientProfile = require('../../models/client-profile-model');
const { getProfile, upsertStep } = require('../../services/clientProfileService');
const clientAuditService = require('../../services/clientAuditService');
const { logger, onboardingLogger } = require('../../config/logger');

/**
 * Client Registration (Email/Password)
 * Creates a new client user account with role enforcement
 * 
 * @route POST /api/auth/client/register
 * @access Public
 */
exports.registerClient = async (req, res, next) => {
  try {
    onboardingLogger.info('Client registration attempt', {
      email: req.body.email,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });

    const payload = { ...req.body, role: 'client' };
    const result = await AuthService.signup(payload);

    onboardingLogger.info('Client registration successful', {
      userId: result.user?._id,
      email: result.user?.email,
    });

    res.status(201).json(result);
  } catch (error) {
    onboardingLogger.error('Client registration failed', {
      error: error.message,
      email: req.body.email,
      stack: error.stack,
    });
    next(error);
  }
};

// Client Google registration/login (role forced to client)
exports.googleClientAuth = async (req, res, next) => {
  try {
    // Reuse existing googleAuth handler but force role to client during creation
    req.desiredRole = 'client';
    // Set portal to client for role validation
    req.body.portal = 'client';
    return authController.googleAuth(req, res, next);
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/client/profile - Fetch current user's client profile
 * Enhanced with deletion check and proper status handling
 */
exports.getClientProfile = async (req, res, next) => {
  const userId = req.user._id;
  const startTime = Date.now();
  
  try {
    onboardingLogger.info('GET /api/client/profile - Request started', {
      userId,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });

    // Fetch profile with deletion check (document, so we can refresh stale completeness)
    const profileDoc = await ClientProfile.findOne({ user: userId })
      .select('+isDeleted +deletedAt +deletedBy');

    // If no profile exists, return null (first-time user)
    if (!profileDoc) {
      onboardingLogger.info('GET /api/client/profile - No profile found (new user)', {
        userId,
        isNewUser: true,
      });

      return res.status(200).json({
        profile: null,
        message: 'No profile found. Please complete your onboarding.',
        isNewUser: true
      });
    }

    // Check if profile is deleted
    if (profileDoc.isDeleted) {
      onboardingLogger.warn('GET /api/client/profile - Profile deleted', {
        userId,
        profileId: profileDoc._id,
        deletedAt: profileDoc.deletedAt,
        deletedBy: profileDoc.deletedBy,
      });
      
      return res.status(403).json({
        status: 'error',
        message: 'Your profile has been deactivated. Please contact support for assistance.',
        code: 'PROFILE_DELETED',
        deletedAt: profileDoc.deletedAt
      });
    }

    // One-step onboarding: basic info = 100%. Refresh stored % if an older weight left it at 60/80.
    const adminOverride =
      profileDoc.profileCompleteness?.adminSetPercentage !== undefined &&
      profileDoc.profileCompleteness?.adminSetPercentage !== null;
    if (!adminOverride) {
      const previousPct = profileDoc.profileCompleteness?.percentage;
      profileDoc.recalculateCompleteness();
      const nextPct = profileDoc.profileCompleteness?.percentage;
      if (previousPct !== nextPct) {
        await profileDoc.save({ validateBeforeSave: false });
        onboardingLogger.info('GET /api/client/profile - Completeness refreshed', {
          userId,
          profileId: profileDoc._id,
          from: previousPct,
          to: nextPct,
        });
      }
    }

    const profile = profileDoc.toObject({ virtuals: true });

    const duration = Date.now() - startTime;
    onboardingLogger.info('GET /api/client/profile - Success', {
      userId,
      profileId: profile._id,
      status: profile.status,
      accountType: profile.accountType,
      completeness: profile.profileCompleteness?.percentage || 0,
      basicInformation: profile.profileCompleteness?.completedSteps?.basicInformation === true,
      duration: `${duration}ms`,
    });

    // Return active profile
    res.status(200).json({ profile });
  } catch (err) {
    const duration = Date.now() - startTime;
    onboardingLogger.error('GET /api/client/profile - Failed', {
      userId,
      error: err.message,
      duration: `${duration}ms`,
      stack: err.stack,
    });
    next(err);
  }
};

/**
 * POST /api/client/onboarding/step/basic-information
 * ONE-STEP MINIMAL ONBOARDING: Save basic client information
 * 
 * This is the ONLY required step for onboarding completion.
 * Preferences and other details can be added later via dashboard.
 * 
 * @route POST /api/client/onboarding/step/basic-information
 * @access Private (Client)
 * 
 * Required Fields (Account Type: Individual):
 * - accountType: 'individual'
 * - address: { street, suburb, state, postcode }
 * 
 * Required Fields (Account Type: Organization):
 * - accountType: 'organization'
 * - organizationName: String (required for organizations)
 * - abn: String (required for organizations)
 * - address: { street, suburb, state, postcode }
 * 
 * Optional Fields (Can be added later):
 * - ndisNumber
 * - emergencyContact
 * - address.coordinates
 * 
 * Automatic Behaviors:
 * - Auto-submits profile when basic info is complete (draft → submitted)
 * - Validates account type-specific requirements
 * - Calculates profile completeness (basic info = 60% minimum)
 * - Logs audit trail for compliance
 */
exports.saveBasicInformationStep = async (req, res, next) => {
  const userId = req.user._id;
  const startTime = Date.now();

  try {
    onboardingLogger.info('Step 1 (Basic Information) - Save attempt', {
      userId,
      accountType: req.body.accountType,
      hasOrganizationName: Boolean(req.body.organizationName),
      hasABN: Boolean(req.body.abn),
      hasAddress: Boolean(req.body.address),
    });

    // Validate account type
    const accountType = req.body.accountType;
    if (!accountType) {
      return next(new AppError('Account type is required', 400));
    }

    if (!['individual', 'organization'].includes(accountType)) {
      return next(new AppError('Invalid account type. Must be "individual" or "organization"', 400));
    }

    // Validate organization-specific fields
    if (accountType === 'organization') {
      if (!req.body.organizationName || !req.body.organizationName.trim()) {
        return next(new AppError('Organization name is required for organization accounts', 400));
      }
      if (!req.body.abn || !req.body.abn.trim()) {
        return next(new AppError('ABN is required for organization accounts', 400));
      }
    }

    // Validate address (required for all account types)
    if (!req.body.address) {
      return next(new AppError('Address is required', 400));
    }

    const { street, suburb, state, postcode } = req.body.address;
    if (!suburb || !suburb.trim() || !state || !state.trim() || !postcode || !postcode.trim()) {
      return next(new AppError('Address must include suburb, state, and postcode', 400));
    }

    // Check if user has an existing profile
    let profile = await ClientProfile.findOne({ user: userId })
      .select('+isDeleted');

    const isNewProfile = !profile;
    const previousStatus = profile?.status;

    // Handle deleted profile
    if (profile && profile.isDeleted) {
      onboardingLogger.warn('Attempt to edit deleted profile', {
        userId,
        profileId: profile._id,
        deletedAt: profile.deletedAt,
      });

      return res.status(403).json({
        status: 'error',
        message: 'Your profile has been deactivated. Please contact support for assistance.',
        code: 'PROFILE_DELETED'
      });
    }

    // Validate edit permissions based on status
    if (profile && profile.status) {
      const editableStatuses = ['draft', 'unverified', 'rejected'];
      if (!editableStatuses.includes(profile.status)) {
        onboardingLogger.warn('Attempt to edit non-editable profile', {
          userId,
          profileId: profile._id,
          status: profile.status,
          editableStatuses,
        });

        // Provide user-friendly message based on status
        let statusMessage = 'Your profile cannot be edited at this time.';
        if (profile.status === 'submitted') {
          statusMessage = 'Your profile has been submitted for review and cannot be edited. Please wait for admin approval or contact support if you need to make changes.';
        } else if (profile.status === 'verified') {
          statusMessage = 'Your profile has been verified and is currently active. Please contact support if you need to make changes.';
        } else if (profile.status === 'active') {
          statusMessage = 'Your profile is currently active. Please contact support if you need to make changes.';
        }

        return res.status(403).json({
          status: 'error',
          message: statusMessage,
          code: 'RESTRICTED_EDIT'
        });
      }
    }

    // Prevent changing account type after profile creation (compliance requirement)
    if (profile && profile.accountType && profile.accountType !== accountType) {
      onboardingLogger.warn('Attempt to change account type', {
        userId,
        profileId: profile._id,
        oldAccountType: profile.accountType,
        newAccountType: accountType,
      });

      return res.status(400).json({
        status: 'error',
        message: 'Account type cannot be changed after profile creation. Please contact support if you need to change your account type.',
        code: 'ACCOUNT_TYPE_LOCKED'
      });
    }

    // Upsert the step (creates profile if doesn't exist)
    // ONE-STEP ONBOARDING: Only step 1 (basic information) is required
    const saved = await upsertStep(req.user, 1, req.body || {});
    
    // Ensure progressStep is set to 1 (single-step onboarding)
    if (saved.progressStep !== 1) {
      saved.progressStep = 1;
      await saved.save();
    }
    
    // Log audit trail for profile creation or update
    if (isNewProfile) {
      await clientAuditService.logProfileCreation(
        saved._id,
        userId,
        { accountType: saved.accountType }
      );
      onboardingLogger.info('Client profile created', {
        profileId: saved._id,
        userId,
        accountType: saved.accountType,
      });
    } else {
      await clientAuditService.logProfileUpdate(
        saved._id,
        userId,
        {
          step: 1,
          after: {
            accountType: saved.accountType,
            organizationName: saved.organizationName,
            abn: saved.abn,
            hasAddress: Boolean(saved.address),
          }
        },
        'Step 1: Basic information updated'
      );
      onboardingLogger.info('Client profile updated - Step 1', {
        profileId: saved._id,
        userId,
        accountType: saved.accountType,
      });
    }
    
    // Get completion data
    const profileCompletion = {
      percentage: saved.profileCompleteness?.percentage || 0,
      completedSections: saved.profileCompleteness?.completedSteps || {}
    };

    // Check if basic info is complete (onboarding completion = 100%)
    const isBasicInfoComplete = profileCompletion.completedSections.basicInformation === true;
    const wasAutoSubmitted = previousStatus === 'draft' && saved.status === 'submitted';
    
    // Log automatic submission if it occurred
    if (wasAutoSubmitted) {
      await clientAuditService.logProfileSubmission(
        saved._id,
        userId,
        profileCompletion.percentage
      );
      await clientAuditService.logStatusChange(
        saved._id,
        userId,
        previousStatus,
        'submitted',
        'Auto-submitted on basic information completion (one-step onboarding)'
      );
      onboardingLogger.info('Profile auto-submitted for review (one-step onboarding)', {
        profileId: saved._id,
        userId,
        accountType: saved.accountType,
        completeness: profileCompletion.percentage,
      });
    }
    
    const duration = Date.now() - startTime;
    onboardingLogger.info('Step 1 (Basic Information) - Save successful', {
      profileId: saved._id,
      userId,
      accountType: saved.accountType,
      completeness: profileCompletion.percentage,
      isBasicInfoComplete,
      wasAutoSubmitted,
      duration: `${duration}ms`,
      isNewProfile,
    });

    // Determine response message
    let message = 'Basic information saved successfully';
    if (isBasicInfoComplete && wasAutoSubmitted) {
      message = 'Profile completed and submitted for admin review!';
    } else if (isBasicInfoComplete) {
      message = 'Basic information complete! Your profile is ready to submit.';
    }

    res.status(200).json({ 
      success: true,
      message,
      data: {
        profile: saved,
        profileCompletion,
        currentStep: 1, // Single-step onboarding - always step 1
        totalSteps: 1, // Single-step onboarding
        isBasicInfoComplete,
        wasAutoSubmitted,
        onboardingComplete: isBasicInfoComplete, // 100% onboarding = basic info complete
        // Note: Preferences can be added later via dashboard (optional, not part of onboarding)
        canAddPreferences: saved.accountType === 'individual' // Only individual clients can add preferences
      }
    });
  } catch (err) {
    const duration = Date.now() - startTime;
    onboardingLogger.error('Step 1 (Basic Information) - Save failed', {
      userId,
      error: err.message,
      duration: `${duration}ms`,
      stack: err.stack,
    });
    next(err);
  }
};

/**
 * POST /api/client/onboarding/step/preferences
 * OPTIONAL STEP: Save client preferences (Individual Clients Only)
 * 
 * NOTE: This is OPTIONAL and can be added later via dashboard.
 * Organizations cannot use profile preferences (each job has unique requirements).
 * 
 * @route POST /api/client/onboarding/step/preferences
 * @access Private (Client)
 * 
 * Account Type: Individual
 * - preferences.supportCategories: Array of NDIS categories (optional)
 * - preferences.serviceRegions: Array of location strings (optional)
 * - preferences.workerPreferences: Object (optional)
 * - preferences.culturalPreferences: Object (optional)
 * - preferences.availability: Array (optional)
 * - preferences.serviceDelivery: Object (optional)
 * 
 * Account Type: Organization
 * - Returns error: Organizations cannot set profile preferences
 * - Each job must have unique requirements
 * 
 * Automatic Behaviors:
 * - Validates account type (only individual clients can set preferences)
 * - Logs audit trail for all changes
 * - Does NOT affect onboarding completion (preferences are optional)
 */
exports.savePreferencesStep = async (req, res, next) => {
  const userId = req.user._id;
  const startTime = Date.now();

  try {
    onboardingLogger.info('Preferences (Optional) - Save attempt', {
      userId,
      hasSupportCategories: Boolean(req.body.preferences?.supportCategories),
      hasServiceRegions: Boolean(req.body.preferences?.serviceRegions),
      hasWorkerPreferences: Boolean(req.body.preferences?.workerPreferences),
      hasCulturalPreferences: Boolean(req.body.preferences?.culturalPreferences),
    });

    // Check if user has an existing profile
    let profile = await ClientProfile.findOne({ user: userId })
      .select('+isDeleted');

    if (!profile) {
      onboardingLogger.error('Preferences - Profile not found', {
        userId,
      });
      return next(new AppError('Please complete Step 1 (Basic Information) first', 400));
    }

    // Validate account type - Organizations cannot set preferences
    if (profile.accountType !== 'individual') {
      onboardingLogger.warn('Attempt to set preferences for organization account', {
        userId,
        profileId: profile._id,
        accountType: profile.accountType,
      });

      return res.status(400).json({
        status: 'error',
        message: 'Organizations cannot set profile preferences. Each job must have unique requirements.',
        code: 'PREFERENCES_NOT_APPLICABLE',
        accountType: profile.accountType
      });
    }

    // Handle deleted profile
    if (profile.isDeleted) {
      onboardingLogger.warn('Attempt to edit deleted profile - Preferences', {
        userId,
        profileId: profile._id,
        deletedAt: profile.deletedAt,
      });

      return res.status(403).json({
        status: 'error',
        message: 'Your profile has been deactivated. Please contact support for assistance.',
        code: 'PROFILE_DELETED'
      });
    }

    // Preferences can be updated at any status (they're optional and don't affect verification)
    // But we still check for deleted status above

    // Update preferences using upsertStep (step 2 for preferences)
    const saved = await upsertStep(req.user, 2, req.body || {});
    
    // Log audit trail for preferences update
    await clientAuditService.logProfileUpdate(
      saved._id,
      userId,
      {
        step: 'preferences',
        after: {
          supportCategories: saved.preferences?.supportCategories,
          serviceRegions: saved.preferences?.serviceRegions,
          hasWorkerPreferences: Boolean(saved.preferences?.workerPreferences),
          hasCulturalPreferences: Boolean(saved.preferences?.culturalPreferences),
        }
      },
      'Preferences updated (optional)'
    );
    
    // Get completion data
    const profileCompletion = {
      percentage: saved.profileCompleteness?.percentage || 0,
      completedSections: saved.profileCompleteness?.completedSteps || {}
    };
    
    const duration = Date.now() - startTime;
    onboardingLogger.info('Preferences (Optional) - Save successful', {
      profileId: saved._id,
      userId,
      accountType: saved.accountType,
      completeness: profileCompletion.percentage,
      hasPreferences: Boolean(saved.preferences?.supportCategories?.length || saved.preferences?.serviceRegions?.length),
      duration: `${duration}ms`,
    });

    res.status(200).json({ 
      success: true,
      message: 'Preferences saved successfully (optional - can be used as job defaults)',
      data: {
        profile: saved,
        profileCompletion,
        // Note: Preferences don't affect onboarding completion
        // They're optional and can be used as defaults when posting jobs
        preferencesSaved: true,
        canUseAsJobDefaults: saved.accountType === 'individual' && 
                            (saved.preferences?.supportCategories?.length > 0 || 
                             saved.preferences?.serviceRegions?.length > 0)
      }
    });
  } catch (err) {
    const duration = Date.now() - startTime;
    onboardingLogger.error('Preferences (Optional) - Save failed', {
      userId,
      error: err.message,
      duration: `${duration}ms`,
      stack: err.stack,
    });
    next(err);
  }
};

/**
 * GET /api/client/onboarding/resume
 * Get current onboarding progress
 * 
 * ONE-STEP ONBOARDING: Only basic info is required
 * Preferences are optional and can be added later
 */
exports.resumeOnboarding = async (req, res, next) => {
  const userId = req.user._id;
  const startTime = Date.now();
  
  try {
    onboardingLogger.info('GET /api/client/onboarding/resume - Request started', {
      userId,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });

    const profile = await ClientProfile.findOne({ user: userId })
      .select('+isDeleted +deletedAt +deletedBy')
      .lean();

    // If no profile exists (new user)
    if (!profile) {
      onboardingLogger.info('GET /api/client/onboarding/resume - No profile found (new user)', {
        userId,
        isNewUser: true,
      });
      
      return res.status(200).json({ 
        success: true,
        data: null,
        isNewUser: true,
        message: 'No profile found. Please start onboarding.',
        onboardingStep: 1 // Start at step 1 (basic info)
      });
    }

    // Check if profile is deleted
    if (profile.isDeleted) {
      onboardingLogger.warn('GET /api/client/onboarding/resume - Profile deleted', {
        userId,
        profileId: profile._id,
        deletedAt: profile.deletedAt,
      });
      
      return res.status(403).json({
        status: 'error',
        message: 'Your profile has been deactivated. Please contact support for assistance.',
        code: 'PROFILE_DELETED',
        deletedAt: profile.deletedAt
      });
    }

    // Calculate onboarding status
    const isBasicInfoComplete = profile.profileCompleteness?.completedSteps?.basicInformation === true;
    const onboardingComplete = isBasicInfoComplete; // One-step onboarding = basic info complete
    const canAddPreferences = profile.accountType === 'individual' && !profile.isDeleted;

    const duration = Date.now() - startTime;
    onboardingLogger.info('GET /api/client/onboarding/resume - Success', {
      userId,
      profileId: profile._id,
      status: profile.status,
      accountType: profile.accountType,
      isBasicInfoComplete,
      onboardingComplete,
      completeness: profile.profileCompleteness?.percentage || 0,
      duration: `${duration}ms`,
    });

    // Return profile with completion data
    res.status(200).json({ 
      success: true,
      data: {
        profile,
        profileCompletion: {
          percentage: profile.profileCompleteness?.percentage || 0,
          completedSections: profile.profileCompleteness?.completedSteps || {}
        },
        onboarding: {
          currentStep: 1, // Single-step onboarding - always step 1
          totalSteps: 1, // Single-step onboarding
          isBasicInfoComplete,
          onboardingComplete, // 100% onboarding = basic info complete
          canAddPreferences, // Only individual clients can add preferences (not part of onboarding)
          hasPreferences: Boolean(
            profile.preferences?.supportCategories?.length > 0 || 
            profile.preferences?.serviceRegions?.length > 0
          )
        },
        status: profile.status,
        accountType: profile.accountType
      }
    });
  } catch (err) {
    const duration = Date.now() - startTime;
    onboardingLogger.error('GET /api/client/onboarding/resume - Failed', {
      userId,
      error: err.message,
      duration: `${duration}ms`,
      stack: err.stack,
    });
    next(err);
  }
};

/**
 * POST /api/client/profile/submit - Manually submit profile for review
 * Allows client to explicitly submit their profile when ready
 * 
 * ONE-STEP ONBOARDING: Only basic info needs to be complete
 * Preferences are optional and don't affect submission eligibility
 */
exports.submitProfileForReview = async (req, res, next) => {
  const userId = req.user._id;
  const startTime = Date.now();
  
  try {
    onboardingLogger.info('POST /api/client/onboarding/submit - Request started', {
      userId,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });

    const profile = await ClientProfile.findOne({ user: userId })
      .select('+isDeleted');

    if (!profile) {
      onboardingLogger.warn('POST /api/client/onboarding/submit - No profile found', {
        userId,
      });
      
      return res.status(404).json({
        status: 'error',
        message: 'No profile found. Please complete your onboarding first.',
        code: 'NO_PROFILE',
        isNewUser: true
      });
    }

    if (profile.isDeleted) {
      onboardingLogger.warn('POST /api/client/onboarding/submit - Profile deleted', {
        userId,
        profileId: profile._id,
        deletedAt: profile.deletedAt,
      });
      
      return res.status(403).json({
        status: 'error',
        message: 'Your profile has been deactivated. Please contact support.',
        code: 'PROFILE_DELETED'
      });
    }

    // Check if already submitted or in later stages
    if (['submitted', 'verified', 'active'].includes(profile.status)) {
      onboardingLogger.info('POST /api/client/onboarding/submit - Already submitted', {
        userId,
        profileId: profile._id,
        currentStatus: profile.status,
      });
      
      return res.status(400).json({
        status: 'error',
        message: `Profile is already ${profile.status}`,
        code: 'ALREADY_SUBMITTED',
        profile: {
          status: profile.status,
          verifiedAt: profile.verifiedAt,
          activationDate: profile.activationDate
        }
      });
    }

    // ONE-STEP ONBOARDING: Only basic info needs to be complete
    const isBasicInfoComplete = profile.profileCompleteness?.completedSteps?.basicInformation === true;
    if (!isBasicInfoComplete) {
      onboardingLogger.warn('POST /api/client/onboarding/submit - Incomplete profile', {
        userId,
        profileId: profile._id,
        completeness: profile.profileCompleteness?.percentage || 0,
        completedSteps: profile.profileCompleteness?.completedSteps || {},
      });
      
      return res.status(400).json({
        status: 'error',
        message: 'Basic information must be complete before submission',
        code: 'INCOMPLETE_PROFILE',
        missingFields: {
          accountType: !profile.accountType,
          address: !profile.address || !profile.address.suburb || !profile.address.state || !profile.address.postcode,
          organizationFields: profile.accountType === 'organization' && (!profile.organizationName || !profile.abn)
        },
        completedSections: profile.profileCompleteness?.completedSteps || {}
      });
    }

    const previousStatus = profile.status;

    // Submit profile
    profile.status = 'submitted';
    profile.lastModifiedAt = new Date();
    await profile.save();

    // Log status change
    await clientAuditService.logStatusChange(
      profile._id,
      userId,
      previousStatus,
      'submitted',
      'Manually submitted for review'
    );

    const duration = Date.now() - startTime;
    onboardingLogger.info('POST /api/client/onboarding/submit - Success', {
      profileId: profile._id,
      userId,
      accountType: profile.accountType,
      previousStatus,
      newStatus: 'submitted',
      duration: `${duration}ms`,
    });

    res.status(200).json({
      status: 'success',
      message: 'Profile submitted for admin review successfully',
      data: {
        profile: profile.toObject(),
        submittedAt: profile.lastModifiedAt
      }
    });
  } catch (err) {
    const duration = Date.now() - startTime;
    onboardingLogger.error('POST /api/client/onboarding/submit - Failed', {
      userId,
      error: err.message,
      duration: `${duration}ms`,
      stack: err.stack,
    });
    next(err);
  }
};


