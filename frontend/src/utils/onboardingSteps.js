/**
 * Shared worker onboarding UI step model (5 steps).
 * Section flags may be saved out of order; progress UI must stay sequential.
 */

export const ONBOARDING_UI_STEPS = [
  { id: 1, keys: ['basicInfo', 'workHistory'] },
  { id: 2, keys: ['availability'] },
  { id: 3, keys: ['references'] },
  { id: 4, keys: ['certifications'] },
  { id: 5, keys: ['healthInformation'] },
]

export const isUiStepSectionComplete = (step, completedSections = {}) => {
  if (!step?.keys?.length) return false
  return step.keys.every((key) => completedSections[key] === true)
}

/**
 * Ordered progress: a step is only "Done" when it and every earlier step
 * have complete section flags. Next is always the first non-Done step.
 */
export const getOrderedOnboardingProgress = (completedSections = {}) => {
  const statuses = []
  let nextStep = null
  let consecutiveDone = 0
  let priorAllDone = true

  for (const step of ONBOARDING_UI_STEPS) {
    const sectionDone = isUiStepSectionComplete(step, completedSections)
    const progressDone = priorAllDone && sectionDone
    if (progressDone) consecutiveDone += 1
    else if (nextStep == null) nextStep = step.id

    statuses.push({
      id: step.id,
      keys: step.keys,
      sectionDone,
      progressDone,
      isNext: nextStep === step.id,
    })

    priorAllDone = progressDone
  }

  return {
    statuses,
    nextStep,
    consecutiveDone,
    remaining: ONBOARDING_UI_STEPS.length - consecutiveDone,
    isComplete: consecutiveDone === ONBOARDING_UI_STEPS.length,
  }
}

/** Completed step ids in order (1..n consecutive only). */
export const getConsecutiveCompletedStepIds = (completedSections = {}) => {
  const { statuses } = getOrderedOnboardingProgress(completedSections)
  return statuses.filter((s) => s.progressDone).map((s) => s.id)
}
