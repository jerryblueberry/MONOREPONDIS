import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import RichTextField, { plainTextLength } from '../ui/rich-text/RichTextField';
import { reflowSummaryHtml } from '../../lib/documentOcr/mapCvOcrToProfile';

const VALIDATION_CONFIG = {
  minLength: 0,
  maxLength: 1500,
  required: false,
};

/**
 * Professional summary for onboarding step 1.
 * Keeps existing length rules; chrome matches other profile fields.
 */
const WorkerBiographySection = ({
  value = '',
  onChange,
  error = null,
  disabled = false,
  label = 'Professional summary',
  description = 'Share your experience and what makes you unique. Optional, but it helps clients understand your strengths.',
  placeholder = 'Describe your experience, key strengths, and what makes you a strong care worker…',
  maxLength = VALIDATION_CONFIG.maxLength,
  minLength = VALIDATION_CONFIG.minLength,
  showCharacterCount = true,
}) => {
  const [biography, setBiography] = useState(value || '');

  useEffect(() => {
    const next = reflowSummaryHtml(value || '');
    setBiography((prev) => (prev === next ? prev : next));
  }, [value]);

  const handleBiographyChange = useCallback(
    (content) => {
      const length = plainTextLength(content);
      if (length > maxLength) return;
      setBiography(content);
      onChange?.(content);
    },
    [maxLength, onChange],
  );

  const validationError = useMemo(() => {
    if (error) return error;
    const length = plainTextLength(biography);
    if (minLength > 0 && length > 0 && length < minLength) {
      return `Professional summary must be at least ${minLength} characters (currently: ${length})`;
    }
    if (length > maxLength) {
      return `Professional summary must not exceed ${maxLength} characters (currently: ${length})`;
    }
    return null;
  }, [error, biography, minLength, maxLength]);

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="biography-heading" className="text-body-md font-semibold text-fg-primary">
            {label}
          </h2>
          {showCharacterCount ? (
            <p
              className={`text-body-sm tabular-nums ${
                plainTextLength(biography) >= maxLength
                  ? 'text-fg-error'
                  : plainTextLength(biography) >= Math.floor(maxLength * 0.9)
                    ? 'text-fg-warning'
                    : 'text-fg-tertiary'
              }`}
            >
              {plainTextLength(biography)}/{maxLength}
            </p>
          ) : null}
        </div>
        <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">{description}</p>
      </div>

      <RichTextField
        id="biography"
        value={biography}
        onChange={handleBiographyChange}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        error={validationError || ''}
        showCount={false}
        editorClassName="[&_.ql-editor]:min-h-24"
      />
    </div>
  );
};

WorkerBiographySection.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func.isRequired,
  error: PropTypes.string,
  disabled: PropTypes.bool,
  label: PropTypes.string,
  description: PropTypes.string,
  placeholder: PropTypes.string,
  maxLength: PropTypes.number,
  minLength: PropTypes.number,
  showCharacterCount: PropTypes.bool,
  fullHeight: PropTypes.bool,
};

export default React.memo(WorkerBiographySection);
