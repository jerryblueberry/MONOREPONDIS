const WorkerProfile = require('../../models/worker-profile-model');

// Define step configuration
const STEP_CONFIG = {
  1: {
    name: 'Basic Info',
    requiredFields: ['biography', 'skillTags', 'expectedHourlyRate', 'languages'],
    weight: 20,
    nextStep: 2
  },
  2: {
    name: 'Availability',
    requiredFields: ['availability'],
    weight: 20,
    nextStep: 3
  },
  3: {
    name: 'Certifications',
    requiredFields: ['certifications', 'residencyStatus'],
    weight: 20,
    nextStep: 4
  },
  4: {
    name: 'Health Information',
    requiredFields: ['healthInformation'],
    weight: 20,
    nextStep: 5
  },
  5: {
    name: 'Work History',
    requiredFields: ['workHistory', 'references'],
    weight: 20,
    nextStep: null
  }
};

/**
 * Calculate the current step and next step based on profile completion
 * @param {Object} profile - The worker profile
 * @returns {Object} Current and next step information
 */
exports.calculateStepProgress = (profile) => {
  const { completedSections } = profile.profileCompleteness;
  
  // Find the first incomplete step
  let currentStep = 1;
  let nextStep = null;
  
  for (let step = 1; step <= 5; step++) {
    const stepConfig = STEP_CONFIG[step];
    const sectionKey = stepConfig.name.toLowerCase().replace(' ', '');
    
    if (!completedSections[sectionKey]) {
      currentStep = step;
      nextStep = stepConfig.nextStep;
      break;
    }
  }
  
  return {
    currentStep,
    nextStep,
    isComplete: profile.profileCompleteness.percentage === 100
  };
};

/**
 * Validate step data before saving
 * @param {number} step - The step number
 * @param {Object} data - The data to validate
 * @returns {Object} Validation result
 */
exports.validateStepData = (step, data) => {
  const stepConfig = STEP_CONFIG[step];
  if (!stepConfig) {
    return {
      isValid: false,
      error: `Invalid step number: ${step}`
    };
  }

  // Check required fields
  for (const field of stepConfig.requiredFields) {
    if (!data[field]) {
      return {
        isValid: false,
        error: `Missing required field: ${field} for step ${step}`
      };
    }
  }

  return { isValid: true };
};

/**
 * Calculate step completion percentage
 * @param {Object} profile - The worker profile
 * @returns {number} Completion percentage
 */
exports.calculateStepCompletion = (profile) => {
  let completedSteps = 0;
  const totalSteps = Object.keys(STEP_CONFIG).length;

  for (const [step, config] of Object.entries(STEP_CONFIG)) {
    const sectionKey = config.name.toLowerCase().replace(' ', '');
    if (profile.profileCompleteness.completedSections[sectionKey]) {
      completedSteps++;
    }
  }

  return (completedSteps / totalSteps) * 100;
};

/**
 * Get step requirements and validation rules
 * @param {number} step - The step number
 * @returns {Object} Step requirements and validation rules
 */
exports.getStepRequirements = (step) => {
  const stepConfig = STEP_CONFIG[step];
  if (!stepConfig) {
    throw new Error(`Invalid step number: ${step}`);
  }

  return {
    name: stepConfig.name,
    requiredFields: stepConfig.requiredFields,
    weight: stepConfig.weight,
    nextStep: stepConfig.nextStep
  };
};

/**
 * Check if a step is ready to be completed
 * @param {Object} profile - The worker profile
 * @param {number} step - The step number
 * @returns {boolean} Whether the step is ready to be completed
 */
exports.isStepReady = (profile, step) => {
  const stepConfig = STEP_CONFIG[step];
  if (!stepConfig) return false;

  const sectionKey = stepConfig.name.toLowerCase().replace(' ', '');
  return profile.profileCompleteness.completedSections[sectionKey];
};

/**
 * Get the next incomplete step
 * @param {Object} profile - The worker profile
 * @returns {number} The next incomplete step number
 */
exports.getNextIncompleteStep = (profile) => {
  for (let step = 1; step <= 5; step++) {
    const stepConfig = STEP_CONFIG[step];
    const sectionKey = stepConfig.name.toLowerCase().replace(' ', '');
    
    if (!profile.profileCompleteness.completedSections[sectionKey]) {
      return step;
    }
  }
  return null;
}; 