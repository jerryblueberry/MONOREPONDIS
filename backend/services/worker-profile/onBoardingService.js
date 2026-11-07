const WorkerProfile = require('../../models/worker-profile-model');
const User = require('../../models/user-model'); // Assuming you have a user model
const { deleteOwnedAsset } = require('../../utils/cloudinary');
const workerAuditService = require('../workerAuditService');
const { invalidateOverviewCache } = require('../../utils/overviewCache');

/**
 * Save onboarding progress for a specific step
 * @param {string} userId - The user ID
 * @param {number} step - The onboarding step number
 * @param {object} data - The data to save for this step
 * @returns {Promise<object>} - The updated worker profile
 */
exports.saveOnboardingProgress = async (userId, step, data) => {
  // Find or create worker profile
  let workerProfile = await WorkerProfile.findOne({ user: userId });

  if (!workerProfile) {
    workerProfile = new WorkerProfile({
      user: userId,
    });
  }

  // Update profile based on the step
  switch (step) {
    case 1: // Basic info (includes CV)
      workerProfile.biography = data.biography;
      workerProfile.skillTags = data.skillTags;
      workerProfile.expectedHourlyRate = data.expectedHourlyRate;
      workerProfile.languages = data.languages;
      // CV is now part of step 1 (basic info)
      if (data.CV !== undefined) {
        const previous = workerProfile.CV;
        const nextId = data.CV && typeof data.CV === 'object' ? data.CV.publicId : null;
        const previousId = previous && typeof previous === 'object' ? previous.publicId : null;
        if (previousId && nextId && previousId !== nextId) {
          await deleteOwnedAsset(previousId, previous.url);
        }
        workerProfile.CV = data.CV;
      }
      break;

    case 2: // Jobs and/or references. Omit a key to leave that list unchanged.
      if (data.workHistory === undefined && data.references === undefined) {
        throw new Error('Work history or references are required');
      }
      if (data.workHistory !== undefined) {
        if (!Array.isArray(data.workHistory) || data.workHistory.length === 0) {
          throw new Error('At least one work experience is required');
        }
        workerProfile.workHistory = data.workHistory;
      }
      if (data.references !== undefined) {
        if (!Array.isArray(data.references) || data.references.length !== 2) {
          throw new Error('Exactly two references are required');
        }
        workerProfile.references = data.references;
      }
      break;

      

    case 3: // Availability
    workerProfile.availability = data.availability;
      
      // if (data.availabilityNotes) {
      //   workerProfile.availability.notes = data.availabilityNotes;
      // }
      break;
      
    case 4: // Certification
    workerProfile.certifications = data.certifications;
      //  wil try later
      
      // workerProfile.residencyStatus = data.residencyStatus;
      break;

      

    case 5: // Health Information
      // Only update health information if it's provided and not empty
      if (data.healthInformation && Object.keys(data.healthInformation).length > 0) {
        // Initialize healthInformation if it doesn't exist
        if (!workerProfile.healthInformation) {
          workerProfile.healthInformation = {};
        }
        
        // Merge the provided health information
        Object.assign(workerProfile.healthInformation, data.healthInformation);
        
        // Mark the field as modified to ensure Mongoose detects changes
        workerProfile.markModified('healthInformation');
      }
      break;
    default:
      throw new Error(`Unknown onboarding step: ${step}`);
  }

 

  // Save the updated profile
  await workerProfile.save();

  // Profile completeness changed — do not keep a stale worker dashboard payload.
  invalidateOverviewCache(userId);

  // Update user record if needed
  const user = await User.findById(userId);
  if (user && !user.workerProfile) {
    user.workerProfile = workerProfile._id;
    await user.save();
  }

  // Compliance trail — never blocks onboarding if audit write fails
  const completeness = workerProfile.profileCompleteness?.percentage ?? null;
  workerAuditService.logOnboardingStep({
    userId,
    profileId: workerProfile._id,
    step,
    completeness,
    meta: {
      fields: Object.keys(data || {}),
    },
  }).catch(() => {});

  return workerProfile;
};

/**
 * Get the current onboarding status
 * @param {string} userId - The user ID
 * @returns {Promise<object>} - The onboarding status
 */
exports.getOnboardingStatus = async (userId) => {
  const workerProfile = await WorkerProfile.findOne({ user: userId });

  if (!workerProfile) {
    return {
      started: false,
      currentStep: 1,
      profileCompletion: {
        percentage: 0,
        completedSections: {
          basicInfo: false,
          workHistory: false,
          references: false,
          availability: false,
          certifications: false,
          healthInformation: false,
        },
      },
    };
  }

  const currentStep = determineCurrentStep(workerProfile);

  return {
    started: true,
    currentStep,
    profileCompletion: workerProfile.profileCompleteness,
    isComplete: workerProfile.profileCompleteness.percentage === 100,
  };
};