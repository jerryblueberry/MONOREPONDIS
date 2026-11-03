import React, { useMemo, useState } from 'react';
import { AlertCircle, Check, ChevronDown, ChevronUp, Circle } from 'lucide-react';

const RequiredFieldsTracker = ({
  fields = [],
  validationErrors = {},
  onFieldClick,
  showDetails = true,
  compact = false,
}) => {
  const [expanded, setExpanded] = useState(true);

  const stats = useMemo(() => {
    const total = fields.length;
    const completed = fields.filter((field) => {
      if (validationErrors[field.key]) return false;
      return field.isCompleted;
    }).length;
    const required = fields.filter((field) => field.required).length;
    const completedRequired = fields.filter(
      (field) => field.required && field.isCompleted && !validationErrors[field.key]
    ).length;

    return {
      total,
      completed,
      required,
      completedRequired,
      progress: total > 0 ? (completed / total) * 100 : 0,
      requiredProgress: required > 0 ? (completedRequired / required) * 100 : 0,
    };
  }, [fields, validationErrors]);

  const hasErrors = Object.keys(validationErrors).length > 0;
  const allDone = stats.total > 0 && stats.completed === stats.total && !hasErrors;

  return (
    <aside
      className={`overflow-hidden rounded-sm border border-border-default bg-bg-elevated ${
        compact ? 'sticky top-4' : ''
      }`}
      aria-label="Profile progress"
    >
      <div className="flex items-start justify-between gap-3 border-b border-border-default px-4 py-4">
        <div className="min-w-0">
          <p className="text-body-md font-medium text-fg-primary">Profile progress</p>
          <p className="mt-1 text-body-sm tabular-nums text-fg-secondary">
            {stats.completed} of {stats.total} fields completed
          </p>
        </div>
        {showDetails ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={expanded ? 'Hide field list' : 'Show field list'}
            onClick={() => setExpanded((open) => !open)}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] lg:hidden"
          >
            {expanded ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
          </button>
        ) : null}
      </div>

      <div className="px-4 py-4">
        <div
          className="h-2 overflow-hidden rounded-full bg-bg-tertiary"
          role="progressbar"
          aria-valuenow={Math.round(stats.progress)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Profile fields completed"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-300 ease-out ${
              hasErrors ? 'bg-bg-error-solid' : allDone ? 'bg-bg-success-solid' : 'bg-bg-brand-solid'
            }`}
            style={{ width: `${stats.progress}%` }}
          />
        </div>
      </div>

      {showDetails && expanded ? (
        <ul className="flex flex-col gap-1 border-t border-border-default px-2 py-3">
          {fields.map((field, index) => {
            const hasError = Boolean(validationErrors[field.key]);
            const isCompleted = field.isCompleted && !hasError;
            return (
              <li key={field.key || index}>
                <button
                  type="button"
                  onClick={() => onFieldClick?.(field.key)}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-sm px-2 py-2.5 text-left hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                      hasError
                        ? 'bg-bg-error-subtle text-fg-error'
                        : isCompleted
                          ? 'bg-bg-success-subtle text-fg-success'
                          : 'bg-bg-tertiary text-fg-tertiary'
                    }`}
                    aria-hidden="true"
                  >
                    {hasError ? (
                      <AlertCircle className="h-3.5 w-3.5" />
                    ) : isCompleted ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Circle className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-body-sm font-medium text-fg-primary">{field.label}</span>
                    {hasError ? (
                      <span className="mt-0.5 block text-body-sm text-fg-error">{validationErrors[field.key]}</span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="border-t border-border-default px-4 py-4">
        <p className="text-body-sm font-medium text-fg-primary">Tips</p>
        <p className="mt-1 text-body-sm text-fg-secondary">
          Complete your profile to help clients understand your expertise.
        </p>
      </div>
    </aside>
  );
};

export default RequiredFieldsTracker;
