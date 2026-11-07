import PropTypes from 'prop-types';
import { ArrowRight, Check, Circle } from 'lucide-react';
import { Button } from '../../../ui/button/button';
import { getCompletenessStatusText } from './utils/helpers';

const SECTION_LABELS = {
  basicInfo: 'Profile',
  workHistory: 'Work history',
  references: 'References',
  availability: 'Availability',
  certifications: 'Certifications',
  healthInformation: 'Health info',
};

const ProfileCompletenessCard = ({
  percentage = 0,
  completedSections = {},
  onContinue,
}) => {
  const safePercentage = Math.max(0, Math.min(100, Number(percentage) || 0));
  const statusText = getCompletenessStatusText(safePercentage);
  const sections = Object.entries(SECTION_LABELS);

  return (
    <section aria-labelledby="overview-completeness-heading" className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h2 id="overview-completeness-heading" className="min-w-0 text-body-md font-semibold text-fg-primary">
          Profile completeness
        </h2>
        <p className="shrink-0 text-body-md font-semibold tabular-nums text-fg-brand">
          {safePercentage}%
        </p>
      </div>
      <p className="mt-1 text-body-sm text-fg-secondary">{statusText}</p>

      <div
        className="mt-4 h-2 overflow-hidden rounded-full bg-bg-tertiary"
        role="progressbar"
        aria-valuenow={safePercentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Profile completeness"
      >
        <div
          className="h-full rounded-full bg-bg-brand-solid transition-[width] duration-300"
          style={{ width: `${safePercentage}%` }}
        />
      </div>

      <ul className="mt-4 divide-y divide-border-default border-t border-border-default">
        {sections.map(([key, label]) => {
          const done = Boolean(completedSections?.[key]);
          return (
            <li key={key} className="flex items-center justify-between gap-3 py-2.5">
              <span className="flex min-w-0 items-center gap-2 text-body-sm text-fg-secondary">
                {done ? (
                  <Check className="size-4 shrink-0 text-fg-success" aria-hidden="true" />
                ) : (
                  <Circle className="size-4 shrink-0 text-fg-tertiary" aria-hidden="true" />
                )}
                <span className={done ? 'text-fg-primary' : undefined}>{label}</span>
              </span>
              <span
                className={
                  done
                    ? 'shrink-0 text-body-sm font-medium text-fg-success'
                    : 'shrink-0 text-body-sm text-fg-tertiary'
                }
              >
                {done ? 'Done' : 'Pending'}
              </span>
            </li>
          );
        })}
      </ul>

      {safePercentage < 100 && onContinue ? (
        <Button
          type="button"
          variant="link"
          size="md"
          className="mt-4 h-auto cursor-pointer px-0 py-0 text-fg-brand"
          trailingIcon={<ArrowRight aria-hidden="true" />}
          onClick={onContinue}
        >
          Continue profile
        </Button>
      ) : null}
    </section>
  );
};

ProfileCompletenessCard.propTypes = {
  percentage: PropTypes.number,
  completedSections: PropTypes.object,
  onContinue: PropTypes.func,
};

export default ProfileCompletenessCard;
