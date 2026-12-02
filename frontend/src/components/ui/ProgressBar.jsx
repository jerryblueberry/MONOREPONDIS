import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from './button/button';
import { FormDialog } from './dialog/FormDialog';
import { Badge } from './badge/badge';

const ProgressBar = ({
  currentStep = 1,
  totalSteps = 5,
  steps = [],
  variant = 'primary',
  animated = true,
  className = '',
  onStepClick,
  completedSteps = [],
  nextAvailableStep = 1,
  title,
  description,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMessage, setModalMessage] = useState('');

  const normalizedStep = Math.min(Math.max(1, currentStep), totalSteps);

  const completionPercentage = useMemo(() => {
    if (totalSteps <= 1) {
      return completedSteps.includes(1) || completedSteps.length >= 1 ? 100 : 0;
    }
    if (completedSteps.length === 0) {
      return ((normalizedStep - 1) / (totalSteps - 1)) * 100;
    }
    const completedCount = completedSteps.length;
    return Math.min((completedCount / totalSteps) * 100, 100);
  }, [completedSteps, normalizedStep, totalSteps]);

  const progressPercentage = useMemo(() => {
    if (totalSteps <= 1) {
      return completedSteps.includes(1) || completedSteps.length >= 1 ? 100 : ((normalizedStep >= 1) ? 50 : 0);
    }
    if (completedSteps.length === totalSteps) return 100;
    return ((normalizedStep - 1) / (totalSteps - 1)) * 100;
  }, [normalizedStep, totalSteps, completedSteps.length, completedSteps]);

  const stepsData = Array.from({ length: totalSteps }).map((_, index) => {
    const stepNumber = index + 1;
    return {
      number: stepNumber,
      label: steps[index]?.label || `Step ${stepNumber}`,
      completed: completedSteps.includes(stepNumber),
      available: stepNumber <= nextAvailableStep,
      ...(steps[index] || {}),
    };
  });

  const handleStepClick = (stepNumber) => {
    if (
      completedSteps.includes(stepNumber) ||
      stepNumber === currentStep ||
      stepNumber === nextAvailableStep
    ) {
      onStepClick?.(stepNumber);
      return;
    }
    if (stepNumber > nextAvailableStep) {
      setModalMessage(`Please complete Step ${currentStep} before proceeding to Step ${stepNumber}.`);
    } else {
      setModalMessage(`Please complete Step ${stepNumber} before proceeding.`);
    }
    setModalOpen(true);
  };

  const rounded = Math.round(completionPercentage);
  const barWidth = Math.min(progressPercentage, 100);
  const trackInset = `${50 / totalSteps}%`;

  const heading = title || 'Profile setup';
  const supporting =
    description
    || (
      <>
        <span className="tabular-nums">{completedSteps.length}</span> of{' '}
        <span className="tabular-nums">{totalSteps}</span> steps
      </>
    );

  return (
    <section className={className} aria-label="Onboarding progress" data-variant={variant} data-animated={animated}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge size="lg" variant="brand" fill="subtle">
              <span className="tabular-nums">Step {normalizedStep} of {totalSteps}</span>
            </Badge>
            {completedSteps.length > 0 ? (
              <p className="text-body-sm tabular-nums text-fg-secondary">
                <span className="font-medium text-fg-primary">{completedSteps.length}</span>
                {' '}complete
              </p>
            ) : null}
          </div>
          <h1 className="mt-2 text-display-xs font-semibold text-fg-primary sm:mt-3">{heading}</h1>
          <p className="mt-1.5 max-w-2xl text-body-sm text-fg-secondary sm:mt-2">{supporting}</p>
        </div>
      </div>

      <div
        className="mt-4 h-1.5 overflow-hidden rounded-full bg-bg-tertiary mx-[var(--progress-inset)] sm:mt-6"
        style={{ '--progress-inset': trackInset }}
        role="progressbar"
        aria-valuenow={rounded}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Onboarding completion"
      >
        <div
          className="h-full rounded-full bg-bg-brand-solid transition-[width] duration-300 ease-out"
          style={{ width: `${barWidth}%` }}
        />
      </div>

      <ol
        className="mt-3 grid w-full gap-0.5 sm:mt-4 sm:gap-1"
        style={{ gridTemplateColumns: `repeat(${totalSteps}, minmax(0, 1fr))` }}
      >
        {stepsData.map((step) => {
          const isCurrent = step.number === normalizedStep;
          const circle = step.completed
            ? 'bg-bg-success-solid text-fg-on-success'
            : isCurrent
              ? 'bg-bg-brand-solid text-fg-on-brand'
              : 'border border-border-strong bg-bg-elevated text-fg-secondary';
          return (
            <li key={step.number} className="min-w-0">
              <button
                type="button"
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={step.label}
                onClick={() => handleStepClick(step.number)}
                className={`flex w-full min-w-0 flex-col items-center gap-1 rounded-sm px-0.5 py-1 text-center focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] sm:gap-2 sm:px-1 ${
                  step.available ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-medium tabular-nums sm:h-8 sm:w-8 sm:text-body-sm ${circle}`}
                >
                  {step.completed ? <Check className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" /> : step.number}
                </span>
                <span
                  className={`w-full max-w-full break-words text-[10px] leading-tight sm:text-body-sm sm:leading-snug ${
                    isCurrent || step.completed ? 'font-medium text-fg-primary' : 'text-fg-secondary'
                  }`}
                >
                  {step.label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <FormDialog
        open={modalOpen}
        onOpenChange={(open) => {
          if (!open) setModalOpen(false);
        }}
        title="Step incomplete"
        description={modalMessage}
        onClose={() => setModalOpen(false)}
        footer={
          <Button type="button" variant="primary" size="lg" className="w-full cursor-pointer sm:ml-auto sm:w-auto" onClick={() => setModalOpen(false)}>
            Got it
          </Button>
        }
      />
    </section>
  );
};

export default ProgressBar;
