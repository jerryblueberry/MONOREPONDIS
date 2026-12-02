import { useCallback, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, Circle } from 'lucide-react';
import { cn } from '../../lib/cn';

/**
 * Compact care-progress track for session list rows.
 * Note → acknowledgement → corrections (visual, not status history).
 */
export function getSessionCareSteps(row) {
  const hasLockedNote = Boolean(
    row?.compliance?.hasLockedNote
      || (Array.isArray(row?.progressNotes)
        && row.progressNotes.some((n) =>
          ['submitted', 'reviewed', 'approved'].includes(n.status),
        )),
  );
  const acknowledged = Boolean(row?.participantAcknowledgement?.signedAt);
  const correctionOpen = (row?.progressNotes || []).some((n) =>
    (n.correctionRequests || []).some((c) => c.status === 'open'),
  );

  return [
    {
      key: 'note',
      label: 'Note',
      detail: hasLockedNote ? 'On file' : 'Pending',
      helper: hasLockedNote
        ? 'Progress note is locked on file for this session.'
        : 'A locked progress note is still needed for this session.',
      done: hasLockedNote,
    },
    {
      key: 'ack',
      label: 'Acknowledge',
      detail: acknowledged ? 'Signed' : 'Needed',
      helper: acknowledged
        ? 'You have acknowledged this support session.'
        : 'Acknowledgement is still needed from you.',
      done: acknowledged,
    },
    {
      key: 'correction',
      label: 'Clear',
      detail: correctionOpen ? 'Open issue' : 'No issues',
      helper: correctionOpen
        ? 'A correction request is open on a progress note.'
        : 'No open correction requests on this session.',
      done: !correctionOpen,
      warn: correctionOpen,
    },
  ];
}

function StepIcon({ step }) {
  if (step.warn) return <AlertTriangle className="size-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" />;
  if (step.done) return <Check className="size-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />;
  return <Circle className="size-3 shrink-0" strokeWidth={2} aria-hidden="true" />;
}

/** Fixed portal tip — survives table overflow clipping. */
function CareStepPill({ step }) {
  const tipId = useId();
  const ref = useRef(null);
  const [pos, setPos] = useState(null);

  const show = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPos({
      top: rect.top,
      left: rect.left + rect.width / 2,
    });
  }, []);

  const hide = useCallback(() => setPos(null), []);

  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-describedby={pos ? tipId : undefined}
        aria-label={`${step.label}: ${step.detail}. ${step.helper}`}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        className={cn(
          'inline-flex h-8 cursor-help items-center gap-1 rounded-full border px-2 text-body-sm font-medium whitespace-nowrap focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
          step.warn
            ? 'border-border-warning bg-bg-warning-subtle text-fg-warning'
            : step.done
              ? 'border-border-success bg-bg-success-subtle text-fg-success'
              : 'border-border-default bg-bg-secondary text-fg-secondary',
        )}
      >
        <StepIcon step={step} />
        {step.label}
      </button>
      {pos
        ? createPortal(
          <div
            id={tipId}
            role="tooltip"
            className="pointer-events-none fixed z-[70] max-w-[16rem] -translate-x-1/2 -translate-y-full rounded-sm bg-fg-primary px-2.5 py-1.5 text-body-sm text-bg-primary shadow-md"
            style={{ top: pos.top - 8, left: pos.left }}
          >
            <p className="font-medium">
              {step.label}
              {' · '}
              {step.detail}
            </p>
            <p className="mt-0.5 opacity-90">{step.helper}</p>
            <span
              aria-hidden="true"
              className="absolute left-1/2 top-full -translate-x-1/2 border-x-4 border-t-4 border-x-transparent border-t-fg-primary"
            />
          </div>,
          document.body,
        )
        : null}
    </>
  );
}

/**
 * @param {'inline' | 'detail'} variant
 * inline = one-line pills for table cells
 * detail = roomier track for drawers
 */
export default function SessionCareSteps({ row, className, variant = 'inline' }) {
  const steps = getSessionCareSteps(row);
  const summary = steps.map((step) => `${step.label}: ${step.detail}`).join(' · ');

  if (variant === 'detail') {
    return (
      <ol
        className={cn('flex min-w-0 items-stretch gap-0', className)}
        aria-label={`Care progress: ${summary}`}
      >
        {steps.map((step, index) => (
          <li key={step.key} className="flex min-w-0 flex-1 items-center">
            <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5 px-1 text-center">
              <span
                className={cn(
                  'flex size-8 items-center justify-center rounded-full border',
                  step.warn
                    ? 'border-border-warning bg-bg-warning-subtle text-fg-warning'
                    : step.done
                      ? 'border-border-success bg-bg-success-subtle text-fg-success'
                      : 'border-border-default bg-bg-secondary text-fg-tertiary',
                )}
              >
                <StepIcon step={step} />
              </span>
              <span className="text-body-sm font-medium text-fg-primary">{step.label}</span>
              <span
                className={cn(
                  'text-body-sm',
                  step.warn ? 'text-fg-warning' : 'text-fg-secondary',
                )}
              >
                {step.detail}
              </span>
              <span className="max-w-[9rem] text-body-sm text-fg-tertiary">{step.helper}</span>
            </div>
            {index < steps.length - 1 ? (
              <span
                className={cn(
                  'mb-8 h-px w-4 shrink-0 self-center',
                  step.done && !steps[index + 1]?.warn ? 'bg-border-success' : 'bg-border-default',
                )}
                aria-hidden="true"
              />
            ) : null}
          </li>
        ))}
      </ol>
    );
  }

  return (
    <ol
      className={cn('inline-flex max-w-full flex-wrap items-center gap-1', className)}
      aria-label={`Care progress: ${summary}`}
    >
      {steps.map((step, index) => (
        <li key={step.key} className="inline-flex items-center gap-1">
          <CareStepPill step={step} />
          {index < steps.length - 1 ? (
            <span className="text-fg-tertiary" aria-hidden="true">
              –
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
