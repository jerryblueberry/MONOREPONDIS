import React, { useCallback, useEffect } from 'react';
import PropTypes from 'prop-types';
import useOnboardingStore from '../../stores/useOnboardingStore';
import { shallow } from 'zustand/shallow';
import { Input } from '../ui/input/input';

const VALIDATION_RULES = {
  expectedHourlyRate: {
    min: 20,
    max: 100,
    required: true,
  },
};

const RATE_INSIGHTS = {
  competitive: { min: 30, max: 50 },
};

/**
 * Expected hourly rate — same validation as before, shared Input chrome.
 */
const ExpectedHourlyRate = ({
  disabled = false,
  onValidationChange,
  showErrors = false,
}) => {
  const expectedHourlyRate = useOnboardingStore(
    (state) => state.profile.expectedHourlyRate,
    shallow
  );
  const updateProfile = useOnboardingStore((state) => state.updateProfile);

  const validateRate = useCallback((rate) => {
    const errors = [];

    if (rate === null || rate === undefined || rate === '') {
      if (VALIDATION_RULES.expectedHourlyRate.required) {
        errors.push('Hourly rate is required');
      }
    } else {
      const rateValue = typeof rate === 'string' ? parseFloat(rate) : rate;

      if (isNaN(rateValue)) {
        errors.push('Please enter a valid number');
      } else if (rateValue < VALIDATION_RULES.expectedHourlyRate.min) {
        errors.push(
          `Rates below $${VALIDATION_RULES.expectedHourlyRate.min} are uncommon on our platform and may receive fewer enquiries.`
        );
      } else if (rateValue > VALIDATION_RULES.expectedHourlyRate.max) {
        errors.push(
          `Rates above $${VALIDATION_RULES.expectedHourlyRate.max} are uncommon and may reduce your match potential.`
        );
      }
    }

    return errors;
  }, []);

  const notifyValidation = useCallback(
    (rate) => {
      const errors = validateRate(rate);
      const errorMessage = errors.length > 0 ? errors[0] : null;

      if (onValidationChange) {
        onValidationChange({
          isValid: errors.length === 0,
          error: errorMessage,
          rate,
        });
      }
    },
    [validateRate, onValidationChange]
  );

  const handleChange = useCallback(
    (e) => {
      const { value } = e.target;
      const processedValue = value === '' ? null : parseFloat(value) || 0;
      updateProfile({ expectedHourlyRate: processedValue });
      notifyValidation(processedValue);
    },
    [updateProfile, notifyValidation]
  );

  useEffect(() => {
    notifyValidation(expectedHourlyRate);
  }, [expectedHourlyRate, notifyValidation]);

  const validationErrors = React.useMemo(
    () => validateRate(expectedHourlyRate),
    [expectedHourlyRate, validateRate]
  );

  const errorMessage = showErrors && validationErrors.length > 0 ? validationErrors[0] : null;
  const hasError = validationErrors.length > 0;
  const helperId = errorMessage ? 'expectedHourlyRate-error' : 'expectedHourlyRate-help';

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <div className="min-w-0">
        <label
          id="hourly-rate-heading"
          htmlFor="expectedHourlyRate"
          className="text-body-md font-semibold text-fg-primary"
        >
          Expected hourly rate
          {VALIDATION_RULES.expectedHourlyRate.required ? (
            <span className="ml-1 text-fg-error" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
        <p className="mt-1 text-body-sm text-fg-secondary">
          Set your preferred hourly rate in AUD ($
          {VALIDATION_RULES.expectedHourlyRate.min}–$
          {VALIDATION_RULES.expectedHourlyRate.max}). Most workers use $
          {RATE_INSIGHTS.competitive.min}–${RATE_INSIGHTS.competitive.max}.
        </p>
      </div>

      <div className="w-full max-w-xs">
        <Input
          id="expectedHourlyRate"
          name="expectedHourlyRate"
          type="number"
          inputMode="decimal"
          size="lg"
          placeholder="35.00"
          leadingText="AUD"
          value={expectedHourlyRate ?? ''}
          onChange={handleChange}
          onWheel={(e) => e.currentTarget.blur()}
          disabled={disabled}
          error={Boolean(errorMessage)}
          required={VALIDATION_RULES.expectedHourlyRate.required}
          min={VALIDATION_RULES.expectedHourlyRate.min}
          max={VALIDATION_RULES.expectedHourlyRate.max}
          step={0.5}
          aria-invalid={hasError && showErrors ? true : undefined}
          aria-required={VALIDATION_RULES.expectedHourlyRate.required}
          aria-describedby={helperId}
          className="bg-bg-secondary"
        />
        {errorMessage ? (
          <p id="expectedHourlyRate-error" role="alert" className="mt-2 text-body-sm text-fg-error">
            {errorMessage}
          </p>
        ) : (
          <p id="expectedHourlyRate-help" className="mt-2 text-body-sm text-fg-tertiary">
            Range: ${VALIDATION_RULES.expectedHourlyRate.min}–$
            {VALIDATION_RULES.expectedHourlyRate.max} / hour
          </p>
        )}
      </div>
    </div>
  );
};

ExpectedHourlyRate.propTypes = {
  disabled: PropTypes.bool,
  onValidationChange: PropTypes.func,
  showErrors: PropTypes.bool,
};

export default ExpectedHourlyRate;
