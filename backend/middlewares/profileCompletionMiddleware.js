/**
 * Aligns with UI / controller NEXT_STEP_ORDER:
 * 1 Profile (basicInfo + workHistory), 2 Availability, 3 References,
 * 4 Certifications, 5 Health.
 */
const NEXT_STEP_ORDER = [
  { keys: ['basicInfo', 'workHistory'], step: 1 },
  { keys: ['availability'], step: 2 },
  { keys: ['references'], step: 3 },
  { keys: ['certifications'], step: 4 },
  { keys: ['healthInformation'], step: 5 },
];

const EMPTY_SECTIONS = {
  basicInfo: false,
  availability: false,
  certifications: false,
  healthInformation: false,
  workHistory: false,
  references: false,
};

const calculateProfileCompletion = (req, res, next) => {
  const workerProfile = req.user.workerProfile;

  if (!workerProfile) {
    req.profileCompletion = {
      percentage: 0,
      step: 0,
      completedSections: { ...EMPTY_SECTIONS },
      currentStep: 1,
      nextAvailableStep: 1,
      isComplete: false,
    };
    return next();
  }

  const completedSections =
    workerProfile.profileCompleteness?.completedSections || EMPTY_SECTIONS;
  const totalSections = 6;
  const completedCount = Object.values(completedSections).filter(Boolean).length;
  const percentage =
    workerProfile.profileCompleteness?.percentage ??
    Math.round((completedCount / totalSections) * 100);

  const { currentStep, nextAvailableStep } = determineSteps({
    profileCompleteness: { completedSections },
  });

  req.profileCompletion = {
    percentage,
    completedSections,
    currentStep,
    nextAvailableStep,
    isComplete: percentage === 100,
  };

  next();
};

function determineSteps(workerProfile) {
  const completedSections =
    workerProfile.profileCompleteness?.completedSections || EMPTY_SECTIONS;

  let currentStep = 1;
  let nextAvailableStep = 1;

  for (const { keys, step } of NEXT_STEP_ORDER) {
    const done = keys.every((k) => completedSections[k]);
    if (done) {
      currentStep = Math.min(step + 1, 5);
      nextAvailableStep = step < 5 ? step + 1 : 6;
    } else {
      // First incomplete UI step
      currentStep = step;
      nextAvailableStep = step;
      break;
    }
  }

  // Profile (step 1) needs both basicInfo and workHistory
  if (!completedSections.basicInfo || !completedSections.workHistory) {
    currentStep = 1;
    nextAvailableStep = 1;
  }

  if (
    completedSections.basicInfo &&
    completedSections.workHistory &&
    completedSections.availability &&
    completedSections.references &&
    completedSections.certifications &&
    completedSections.healthInformation
  ) {
    currentStep = 5;
    nextAvailableStep = 6;
  }

  return { currentStep, nextAvailableStep };
}

module.exports = {
  calculateProfileCompletion,
  determineSteps,
  NEXT_STEP_ORDER,
};
