import { useMemo } from 'react';
import PropTypes from 'prop-types';
import { Briefcase, Pencil, Plus } from 'lucide-react';
import { Badge } from '../../../ui/badge';
import { Button } from '../../../ui/button/button';
import { calculateDuration, formatDisplayDate } from './utils/workHistoryUtils';
import {
  editControlClassName,
  listRowClassName,
  sectionClassName,
  sectionHeaderClassName,
} from './workHistoryUi';

const WorkExperience = ({
  workHistory = [],
  isLoading = false,
  onEditClick,
}) => {
  const jobs = useMemo(
    () => (Array.isArray(workHistory) ? workHistory : []),
    [workHistory],
  );

  if (isLoading) {
    return (
      <section className={`${sectionClassName} py-8`}>
        <p className="text-body-sm text-fg-secondary">Loading work experience…</p>
      </section>
    );
  }

  return (
    <section className={sectionClassName} aria-labelledby="work-experience-heading">
      <div className={sectionHeaderClassName}>
        <div className="min-w-0">
          <h2 id="work-experience-heading" className="text-body-md font-medium text-fg-primary">
            Work experience
          </h2>
          <p className="mt-1 text-body-sm text-fg-secondary">
            Roles clients and employers review with your profile.
          </p>
        </div>
        {onEditClick ? (
          <button
            type="button"
            aria-label="Edit work experience"
            onClick={onEditClick}
            className={editControlClassName}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit
          </button>
        ) : null}
      </div>

      {jobs.length === 0 ? (
        <div className="flex flex-col items-start gap-3 py-8 sm:items-center sm:py-10 sm:text-center">
          <span className="inline-flex size-11 items-center justify-center rounded-sm bg-bg-secondary text-fg-secondary">
            <Briefcase className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="max-w-md">
            <p className="text-body-md font-medium text-fg-primary">No work experience yet</p>
            <p className="mt-1 text-body-sm text-fg-secondary">
              Add roles from your career so clients can understand your background.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            leadingIcon={<Plus aria-hidden="true" />}
            onClick={onEditClick}
            className="cursor-pointer"
          >
            Add experience
          </Button>
        </div>
      ) : (
        <ul className="divide-y divide-border-default">
          {jobs.map((job, index) => {
            const title = job.title || job.position || 'Role';
            const current = Boolean(job.current || job.currentlyWorking);
            const start = formatDisplayDate(job.startDate);
            const end = current ? 'Present' : formatDisplayDate(job.endDate);
            const duration = calculateDuration(job.startDate, current ? null : job.endDate);
            const description = String(job.description || '')
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();

            return (
              <li key={job._id || `${title}-${index}`}>
                <div className={listRowClassName}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-body-md font-medium text-fg-primary">{title}</p>
                      {current ? (
                        <Badge size="lg" variant="success" fill="subtle">Current</Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 text-body-sm text-fg-secondary">
                      {[job.company, job.location].filter(Boolean).join(' · ') || 'Company not set'}
                    </p>
                    <p className="mt-1 text-body-sm tabular-nums text-fg-secondary">
                      {start} – {end}
                      <span className="text-fg-tertiary"> · {duration}</span>
                    </p>
                    {description ? (
                      <p className="mt-2 line-clamp-2 text-body-sm text-fg-secondary">
                        {description}
                      </p>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

WorkExperience.propTypes = {
  workHistory: PropTypes.array,
  isLoading: PropTypes.bool,
  onEditClick: PropTypes.func,
};

export default WorkExperience;
