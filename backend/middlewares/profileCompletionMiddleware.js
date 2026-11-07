const calculateProfileCompletion = (req, res, next) => {
    const workerProfile = req.user.workerProfile;
  
    if (!workerProfile) {
      req.profileCompletion = { 
        percentage: 0, 
        step: 0,
        completedSections: {
          basicInfo: false,
          availability: false,
          certifications: false,
          healthInformation: false,
          workHistory: false,
          references: false,
        }
      };
      return next();
    }
  
    // Calculate completion percentage
    const totalSections = 6;
    const completedCount = Object.values(workerProfile.profileCompleteness.completedSections)
      .filter(Boolean).length;
    const percentage = Math.round((completedCount / totalSections) * 100);
  
    // Determine current and next available steps
    const { currentStep, nextAvailableStep } = determineSteps(workerProfile);
  
    req.profileCompletion = {
      percentage,
      completedSections: workerProfile.profileCompleteness.completedSections,
      currentStep,
      nextAvailableStep,
      isComplete: percentage === 100
    };
  
    next();
  };
  
  function determineSteps(workerProfile) {
    const { completedSections } = workerProfile.profileCompleteness;
    let currentStep = 1;
    let nextAvailableStep = 1;
  
    // Find the highest completed step
    if (completedSections.basicInfo) {
      currentStep = 2;
      nextAvailableStep = 2;
    }
    if (completedSections.availability) {
      currentStep = 3;
      nextAvailableStep = 3;
    }
    if (completedSections.certifications) {
      currentStep = 4;
      nextAvailableStep = 4;
    }
    if (completedSections.healthInformation) {
      currentStep = 5;
      nextAvailableStep = 5;
    }
    if (completedSections.workHistory) {
      currentStep = 5;
      nextAvailableStep = 6; // Profile is complete
    }
  
    return { currentStep, nextAvailableStep };
  }
  
  // Export as an object with the middleware function
  module.exports = {
    calculateProfileCompletion,
    determineSteps
  };