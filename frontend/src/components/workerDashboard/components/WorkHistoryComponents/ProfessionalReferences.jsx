import { useMemo } from 'react';
import PropTypes from 'prop-types';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { Pencil, Plus, Users } from 'lucide-react';
import { Badge } from '../../../ui/badge';
import { Button } from '../../../ui/button/button';
import { getStatusLabel, getStatusVariant } from './utils/workHistoryUtils';
import {
  editControlClassName,
  sectionClassName,
  sectionHeaderClassName,
} from './workHistoryUi';

const formatPhone = (value) => {
  if (!value) return '';
  const parsed = parsePhoneNumberFromString(String(value));
  if (parsed?.isValid()) return parsed.formatInternational();
  return String(value);
};

const ProfessionalReferences = ({
  references = [],
  isLoading = false,
  isError = false,
  error = null,
  onRetry = null,
  onEditClick = null,
}) => {
  const list = useMemo(
    () => (Array.isArray(references) ? references : []),
    [references],
  );

  if (isLoading) {
    return (
      <section className={`${sectionClassName} py-8`}>
        <p className="text-body-sm text-fg-secondary">Loading references…</p>
      </section>
    );
  }

  return (
    <section className={sectionClassName} aria-labelledby="professional-references-heading">
      <div className={sectionHeaderClassName}>
        <div className="min-w-0">
          <h2 id="professional-references-heading" className="text-body-md font-medium text-fg-primary">
            Professional references
          </h2>
          <p className="mt-1 text-body-sm text-fg-secondary">
            People who can confirm how you work.
          </p>
        </div>
        {onEditClick ? (
          <button
            type="button"
            aria-label="Edit professional references"
            onClick={onEditClick}
            className={editControlClassName}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit
          </button>
        ) : null}
      </div>

      {isError && !list.length ? (
        <div className="flex flex-col items-start gap-3 py-8">
          <p className="text-body-sm text-fg-error">
            {error?.message || 'Could not load references.'}
          </p>
          {onRetry ? (
            <Button type="button" variant="secondary" size="md" onClick={onRetry} className="cursor-pointer">
              Try again
            </Button>
          ) : null}
        </div>
      ) : null}

      {!isError && list.length === 0 ? (
        <div className="flex flex-col items-start gap-3 py-8 sm:items-center sm:py-10 sm:text-center">
          <span className="inline-flex size-11 items-center justify-center rounded-sm bg-bg-secondary text-fg-secondary">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="max-w-md">
            <p className="text-body-md font-medium text-fg-primary">No references yet</p>
            <p className="mt-1 text-body-sm text-fg-secondary">
              Add two professional contacts so verification can begin.
            </p>
          </div>
          {onEditClick ? (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              leadingIcon={<Plus aria-hidden="true" />}
              onClick={onEditClick}
              className="cursor-pointer"
            >
              Add references
            </Button>
          ) : null}
        </div>
      ) : null}

      {list.length > 0 ? (
        <ul className="divide-y divide-border-default">
          {list.map((ref, index) => {
            const name = ref.name || 'Reference';
            const status = ref.status || (ref.verified ? 'Verified' : 'Pending');
            const roleLine = [ref.position, ref.company].filter(Boolean).join(' · ');
            const phone = formatPhone(ref.phone);

            return (
              <li key={ref._id || ref.email || `ref-${index}`}>
                <div className="flex items-start justify-between gap-3 py-3.5 sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body-md font-medium text-fg-primary">{name}</p>
                    <p className="mt-1 truncate text-body-sm text-fg-secondary">
                      {roleLine || 'Details not set'}
                    </p>
                    {ref.email ? (
                      <p className="mt-1 truncate text-body-sm text-fg-secondary">{ref.email}</p>
                    ) : null}
                    {phone ? (
                      <p className="mt-0.5 text-body-sm tabular-nums text-fg-secondary">{phone}</p>
                    ) : null}
                  </div>
                  <Badge
                    size="lg"
                    variant={getStatusVariant(status)}
                    fill="subtle"
                    className="shrink-0"
                  >
                    {getStatusLabel(status)}
                  </Badge>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
};

ProfessionalReferences.propTypes = {
  references: PropTypes.array,
  isLoading: PropTypes.bool,
  isError: PropTypes.bool,
  error: PropTypes.object,
  onRetry: PropTypes.func,
  onEditClick: PropTypes.func,
};

export default ProfessionalReferences;
