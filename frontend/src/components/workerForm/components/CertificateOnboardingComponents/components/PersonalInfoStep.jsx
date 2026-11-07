import React from 'react';
import PropTypes from 'prop-types';
import {
  BadgeCheck,
  Briefcase,
  Clock3,
  FileCheck2,
  FileText,
  GraduationCap,
  IdCard,
  Plane,
} from 'lucide-react';
import { RESIDENCY_STATUSES } from '../constants';

const RESIDENCY_ICONS = {
  Citizen: IdCard,
  NZCitizen: IdCard,
  PermanentResident: FileCheck2,
  StudentVisa: GraduationCap,
  TemporaryGraduateVisa: Briefcase,
  TSS: Briefcase,
  BridgingVisa: Clock3,
  OtherTemporaryVisa: Plane,
};

const PersonalInfoStep = ({
  residencyStatus,
  formErrors,
  onResidencyStatusChange,
}) => {
  const selected = RESIDENCY_STATUSES.find((option) => option.value === residencyStatus);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-6">
      <header className="min-w-0 w-full text-center">
        <h1 className="text-display-xs font-semibold text-fg-primary">Personal information</h1>
        <p className="mx-auto mt-2 max-w-2xl text-body-sm text-fg-secondary">
          Choose the residency status that matches your situation. We use it for residency-specific
          documents only — shared certificates you already added (and their uploads) are kept.
        </p>
      </header>

      <section
        className="w-full rounded-md border border-border-default bg-bg-primary p-4 sm:p-6"
        aria-labelledby="residency-status-label"
      >
        <div className="text-center">
          <p id="residency-status-label" className="text-body-sm font-medium text-fg-primary">
            Residency status
            <span className="text-fg-error" aria-hidden="true"> *</span>
          </p>
          <p className="mt-1 text-body-sm text-fg-secondary">
            Pick one option below. You can change this later if needed.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-labelledby="residency-status-label"
          aria-required="true"
          aria-invalid={Boolean(formErrors.residencyStatus) || undefined}
          className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          {RESIDENCY_STATUSES.map((option) => {
            const Icon = RESIDENCY_ICONS[option.value] || FileText;
            const isSelected = residencyStatus === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onResidencyStatusChange(option.value)}
                className={[
                  'flex cursor-pointer items-start gap-3 rounded-md border p-4 text-left transition-colors',
                  'focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
                  isSelected
                    ? 'border-border-brand bg-bg-brand-subtle'
                    : 'border-border-default bg-bg-secondary hover:border-border-strong hover:bg-bg-primary',
                ].join(' ')}
              >
                <span
                  className={[
                    'mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm',
                    isSelected ? 'bg-bg-brand-solid text-fg-on-brand' : 'bg-bg-primary text-fg-secondary',
                  ].join(' ')}
                  aria-hidden="true"
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className={`text-body-sm font-medium ${isSelected ? 'text-fg-brand' : 'text-fg-primary'}`}>
                      {option.label}
                    </span>
                    {isSelected ? (
                      <BadgeCheck className="h-4 w-4 shrink-0 text-fg-brand" aria-hidden="true" />
                    ) : null}
                  </span>
                  {option.description ? (
                    <span className="mt-1 block text-body-sm text-fg-secondary">
                      {option.description}
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>

        {formErrors.residencyStatus ? (
          <p className="mt-3 text-center text-body-sm text-fg-error" role="alert">
            {formErrors.residencyStatus}
          </p>
        ) : null}

        {selected ? (
          <div
            role="status"
            className="mt-5 flex items-start gap-3 rounded-md border border-border-default bg-bg-secondary px-4 py-3 text-left"
          >
            <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-fg-success" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-body-sm font-medium text-fg-primary">{selected.label}</p>
              <p className="mt-1 text-body-sm text-fg-secondary">
                Next you will add the certifications that apply to this residency status.
              </p>
            </div>
          </div>
        ) : null}

        <p className="mt-4 text-center text-body-sm text-fg-tertiary">
          You can update this later if your situation changes.
        </p>
      </section>
    </div>
  );
};

PersonalInfoStep.propTypes = {
  residencyStatus: PropTypes.string,
  formErrors: PropTypes.object,
  onResidencyStatusChange: PropTypes.func.isRequired,
};

export default PersonalInfoStep;
