import { useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, User, Briefcase, Calendar, GraduationCap, Shield } from 'lucide-react';
import { Badge } from '../../../ui/badge';
import useOnboardingStore from '../../../../stores/useOnboardingStore';
import { getOrderedOnboardingProgress } from '../../../../utils/onboardingSteps';

const STEPS_CONFIG = [
  {
    id: 1,
    keys: ['basicInfo', 'workHistory'],
    title: 'Profile and experience',
    desc: 'CV, skills, languages, and work experience',
    reason: 'Your CV, skills, and work experience are what clients read first.',
    icon: User,
  },
  {
    id: 2,
    keys: ['availability'],
    title: 'Availability and location',
    desc: 'Working hours and travel preferences',
    reason: 'Your hours and how far you can travel decide which shifts can be offered to you.',
    icon: Calendar,
  },
  {
    id: 3,
    keys: ['references'],
    title: 'References',
    desc: 'Two professional references',
    reason: 'Two references let employers confirm the care you have already given.',
    icon: Briefcase,
  },
  {
    id: 4,
    keys: ['certifications'],
    title: 'Certifications and qualifications',
    desc: 'Credentials and documents',
    reason: 'Credentials and documents are checked before a client is introduced.',
    icon: GraduationCap,
  },
  {
    id: 5,
    keys: ['healthInformation'],
    title: 'Health and compliance',
    desc: 'Medical clearance and vaccinations',
    reason: 'Medical clearance and vaccinations are recorded here so a placement can go ahead.',
    icon: Shield,
  },
];

const BENEFITS = [
  'Clients see a finished profile before they accept a support worker.',
  'Your credentials are checked once, then used for every shift.',
  'Availability is what decides which jobs reach you.',
];

const OnboardingPrompt = ({
  percentage = 0,
  nextStep = 1,
  onContinue = () => {},
  completedSteps,
  completedSections = {},
}) => {
  const navigate = useNavigate();
  const setStep = useOnboardingStore((state) => state.setStep);

  const safePercentage = useMemo(
    () => (Number.isFinite(percentage) ? Math.min(Math.max(percentage, 0), 100) : 0),
    [percentage]
  );

  const orderedProgress = useMemo(
    () => getOrderedOnboardingProgress(completedSections || {}),
    [completedSections]
  );

  const statusById = useMemo(() => {
    const map = new Map();
    orderedProgress.statuses.forEach((status) => map.set(status.id, status));
    return map;
  }, [orderedProgress]);

  const derivedCompleted = useMemo(() => {
    if (completedSections && typeof completedSections === 'object') {
      return orderedProgress.consecutiveDone;
    }
    if (typeof completedSteps === 'number' && !Number.isNaN(completedSteps)) {
      return Math.min(Math.max(completedSteps, 0), STEPS_CONFIG.length);
    }
    return Math.min(Math.floor(safePercentage / 20), STEPS_CONFIG.length);
  }, [completedSections, completedSteps, orderedProgress.consecutiveDone, safePercentage]);

  const resolvedNextStep = useMemo(() => {
    if (completedSections && typeof completedSections === 'object') {
      return orderedProgress.nextStep;
    }
    return nextStep || derivedCompleted + 1;
  }, [completedSections, orderedProgress.nextStep, nextStep, derivedCompleted]);

  const isStepCompleted = useCallback(
    (step) => Boolean(statusById.get(step.id)?.progressDone),
    [statusById]
  );

  const handleContinue = useCallback(() => {
    if (onContinue && typeof onContinue === 'function') {
      onContinue();
      return;
    }
    if (resolvedNextStep) {
      navigate('/onboarding');
      setTimeout(() => setStep(resolvedNextStep), 100);
    } else {
      navigate('/dashboard');
    }
  }, [onContinue, navigate, resolvedNextStep, setStep]);

  const handleStepClick = useCallback((stepId) => {
    const status = statusById.get(stepId);
    const canOpen = Boolean(
      status?.progressDone
      || status?.isNext
      || stepId === resolvedNextStep
    );
    if (!canOpen) return;
    navigate('/onboarding');
    setTimeout(() => setStep(stepId), 100);
  }, [navigate, setStep, statusById, resolvedNextStep]);

  const isComplete = derivedCompleted === STEPS_CONFIG.length || orderedProgress.isComplete;
  const remainingSteps = STEPS_CONFIG.length - derivedCompleted;
  const continueLabel = remainingSteps === 1 ? 'Complete final step' : 'Continue setup';
  const nextStepConfig = STEPS_CONFIG.find((step) => step.id === resolvedNextStep) || STEPS_CONFIG[derivedCompleted] || null;
  const nextHeading = nextStepConfig
    ? `${derivedCompleted === 0 ? 'Start with' : 'Continue with'} ${nextStepConfig.title}`
    : 'Finish the remaining sections';

  if (isComplete) {
    return (
      <section className="rounded-sm border border-border-success bg-bg-success-subtle px-4 py-8 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-bg-success-solid text-fg-on-success">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-display-xs font-semibold text-fg-primary">Profile complete</h1>
        <p className="mx-auto mt-2 max-w-2xl text-body-sm text-fg-secondary">
          Your profile is complete and ready to receive job matches.
        </p>
        <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row">
          <button
            type="button"
            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-sm border border-border-default bg-bg-elevated px-4 text-body-sm font-medium text-fg-primary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
            onClick={() => navigate('/dashboard/profile')}
          >
            View profile
          </button>
          <button
            type="button"
            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-sm bg-bg-brand-solid px-4 text-body-sm font-medium text-fg-on-brand hover:bg-bg-brand-solid-hover focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
            onClick={() => navigate('/dashboard')}
          >
            Explore jobs
          </button>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="profile-setup-title">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 id="profile-setup-title" className="text-display-xs font-semibold text-fg-primary">
            Complete your profile
          </h1>
          <p className="mt-2 max-w-2xl text-body-sm text-fg-secondary">
            {remainingSteps} {remainingSteps === 1 ? 'step' : 'steps'} remaining before you can be matched with clients.
          </p>
        </div>
        <button
          type="button"
          className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-sm bg-bg-brand-solid px-4 text-body-sm font-medium text-fg-on-brand hover:bg-bg-brand-solid-hover focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
          onClick={handleContinue}
        >
          {continueLabel}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>

      <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-sm border border-border-default bg-bg-elevated px-4 py-4">
          <p className="text-body-md font-medium text-fg-primary">{nextHeading}</p>
          {nextStepConfig && (
            <p className="mt-1 max-w-xl text-body-sm text-fg-secondary">{nextStepConfig.reason}</p>
          )}
        </div>
        <ul className="flex flex-col justify-center gap-3 rounded-sm border border-border-default bg-bg-elevated px-4 py-4">
          {BENEFITS.map((item) => (
            <li key={item} className="flex gap-2 text-body-sm text-fg-secondary">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-fg-brand" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <ol className="mt-8 hidden min-[900px]:grid min-[900px]:grid-cols-5" aria-label="Profile setup progress">
        {STEPS_CONFIG.map((step, index) => {
          const completed = isStepCompleted(step);
          const current = resolvedNextStep === step.id && !completed;
          const canOpen = completed || current;
          return (
            <li key={step.id} className="relative flex">
              {index < STEPS_CONFIG.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`absolute top-4 left-1/2 h-px w-full ${completed ? 'bg-bg-success-solid' : 'bg-border-strong'}`}
                />
              )}
              <button
                type="button"
                disabled={!canOpen}
                aria-disabled={!canOpen}
                className={`relative z-10 flex w-full flex-col items-center gap-2 px-1 text-center focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] ${
                  canOpen ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'
                }`}
                onClick={() => handleStepClick(step.id)}
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-body-sm font-medium tabular-nums ${
                    completed
                      ? 'bg-bg-success-solid text-fg-on-success'
                      : current
                        ? 'bg-bg-brand-solid text-fg-on-brand'
                        : 'border border-border-strong bg-bg-elevated text-fg-secondary'
                  }`}
                >
                  {completed ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : step.id}
                </span>
                <span className={`text-body-sm ${current || completed ? 'font-medium text-fg-primary' : 'text-fg-secondary'}`}>
                  {step.title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <ul className="mt-8 grid grid-cols-1 gap-3 md:grid-cols-2">
        {STEPS_CONFIG.map((step) => {
          const completed = isStepCompleted(step);
          const current = resolvedNextStep === step.id && !completed;
          const canOpen = completed || current;
          const Icon = step.icon;
          return (
            <li key={step.id}>
              <button
                type="button"
                disabled={!canOpen}
                aria-disabled={!canOpen}
                className={`flex w-full items-center gap-3 rounded-sm border p-4 text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] ${
                  canOpen ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'
                } ${
                  current
                    ? 'border-border-brand bg-bg-brand-subtle'
                    : canOpen
                      ? 'border-border-default bg-bg-elevated hover:bg-bg-secondary'
                      : 'border-border-default bg-bg-elevated'
                }`}
                aria-current={current ? 'step' : undefined}
                onClick={() => handleStepClick(step.id)}
              >
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                  completed ? 'bg-bg-success-subtle text-fg-success' : current ? 'bg-bg-brand-solid text-fg-on-brand' : 'bg-bg-secondary text-fg-secondary'
                }`}>
                  {completed ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : <Icon className="h-4 w-4" aria-hidden="true" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-body-md font-medium text-fg-primary">{step.title}</span>
                  <span className="mt-1 block text-body-sm text-fg-secondary">{step.desc}</span>
                </span>
                {completed ? <Badge variant="success" size="lg" className="shrink-0">Done</Badge> : null}
                {current ? <Badge variant="brand" size="lg" className="shrink-0">Next</Badge> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

OnboardingPrompt.propTypes = {
  percentage: PropTypes.number,
  nextStep: PropTypes.number,
  onContinue: PropTypes.func,
  completedSteps: PropTypes.number,
  completedSections: PropTypes.shape({
    basicInfo: PropTypes.bool,
    workHistory: PropTypes.bool,
    availability: PropTypes.bool,
    references: PropTypes.bool,
    certifications: PropTypes.bool,
    healthInformation: PropTypes.bool,
  }),
};

export default OnboardingPrompt;
