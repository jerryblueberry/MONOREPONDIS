import React, { useCallback } from 'react';
import PropTypes from 'prop-types';
import SuburbSelector from '../SuburbSelector';

const TRAVEL_PRESETS = [10, 20, 30, 50];
const TRAVEL_MIN = 1;
const TRAVEL_MAX = 100;

function travelHint(km) {
  if (km < 10) return 'Under 10 km may limit nearby job matches.';
  if (km <= 30) return 'A solid range for local support work.';
  if (km <= 50) return 'Wider reach. Expect longer travel between clients.';
  return 'A large radius. Confirm you can travel this far for shifts.';
}

function travelTone(km) {
  if (km < 10) return 'warning';
  return 'brand';
}

const LocationTravelSection = ({
  availability,
  updateAvailability,
  errors,
  setErrors,
  touched = {},
  validationState = {},
  onSuburbChange,
  onTravelDistanceChange,
}) => {
  const travelDistance = availability.kmWillingToTravel || 20;
  const suburb = availability.suburb || '';
  const clamped = Math.min(TRAVEL_MAX, Math.max(TRAVEL_MIN, travelDistance));
  const fillPercent = ((clamped - TRAVEL_MIN) / (TRAVEL_MAX - TRAVEL_MIN)) * 100;
  const tone = travelTone(travelDistance);
  const isWarning = tone === 'warning';

  const setTravel = useCallback((raw) => {
    const next = Math.min(TRAVEL_MAX, Math.max(TRAVEL_MIN, Number(raw) || TRAVEL_MIN));
    if (onTravelDistanceChange) onTravelDistanceChange(next);
    else {
      updateAvailability({ kmWillingToTravel: next });
      setErrors((prev) => ({ ...prev, travelDistance: null }));
    }
  }, [onTravelDistanceChange, updateAvailability, setErrors]);

  const travelError = (touched.travelDistance && validationState.travelDistance?.status === 'error'
    ? (validationState.travelDistance.error || errors.travelDistance)
    : null) || (!touched.travelDistance && errors.travelDistance ? errors.travelDistance : null);

  const travelWarning = touched.travelDistance && validationState.travelDistance?.status === 'warning'
    ? validationState.travelDistance.message
    : null;

  const suburbError = (touched.suburb && validationState.suburb?.status === 'error'
    ? (validationState.suburb.error || 'Please enter your location')
    : null) || (!touched.suburb && errors.suburb ? errors.suburb : null);

  const fillColor = isWarning
    ? 'var(--color-bg-warning-solid)'
    : 'var(--color-bg-brand-solid)';
  const trackFill = `linear-gradient(to right, ${fillColor} 0%, ${fillColor} ${fillPercent}%, var(--color-bg-tertiary) ${fillPercent}%, var(--color-bg-tertiary) 100%)`;

  return (
    <div className="flex flex-col gap-8">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <label htmlFor="suburb-search" className="text-body-sm font-medium text-fg-primary">
            Your location
            <span className="text-fg-error" aria-hidden="true"> *</span>
          </label>
          <p className="text-body-sm text-fg-secondary">Suburb or postcode</p>
        </div>
        <div className="mt-3">
          <SuburbSelector
            suburbInput={suburb}
            setSuburbInput={onSuburbChange || ((val) => updateAvailability({ suburb: val }))}
            updateAvailability={updateAvailability}
            errors={errors}
            setErrors={setErrors}
          />
        </div>
        {suburbError ? (
          <p className="mt-2 text-body-sm text-fg-error" role="alert">{suburbError}</p>
        ) : suburb ? (
          <p className="mt-2 text-body-sm text-fg-secondary" aria-live="polite">
            Matching jobs near <span className="font-medium text-fg-primary">{suburb}</span>
          </p>
        ) : null}
      </div>

      <div className="min-w-0 border-t border-border-strong pt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="min-w-0">
            <label htmlFor="travel-radius" className="text-body-sm font-medium text-fg-primary">
              Travel radius
            </label>
            <p className="mt-1 text-body-sm text-fg-secondary">
              How far you can travel for work
            </p>
          </div>
          <p
            className={[
              'shrink-0 text-body-md font-semibold tabular-nums',
              isWarning ? 'text-fg-warning' : 'text-fg-brand',
            ].join(' ')}
            aria-live="polite"
          >
            {travelDistance}
            <span className="ml-1 text-body-sm font-medium text-fg-secondary">km</span>
          </p>
        </div>

        <div className="mt-4 flex flex-col gap-4">
          <div className="rounded-sm border border-border-default bg-bg-secondary px-4 py-4 focus-within:border-border-brand focus-within:bg-bg-primary">
            <input
              id="travel-radius"
              type="range"
              min={TRAVEL_MIN}
              max={TRAVEL_MAX}
              step={1}
              value={travelDistance}
              onChange={(event) => setTravel(event.target.value)}
              aria-valuemin={TRAVEL_MIN}
              aria-valuemax={TRAVEL_MAX}
              aria-valuenow={travelDistance}
              aria-valuetext={`${travelDistance} kilometres`}
              aria-describedby="travel-radius-hint"
              style={{ background: trackFill }}
              className={[
                'block h-2 w-full cursor-pointer appearance-none rounded-full',
                'focus-visible:outline-none',
                '[&::-webkit-slider-runnable-track]:h-2 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-transparent',
                '[&::-webkit-slider-thumb]:-mt-1.5 [&::-webkit-slider-thumb]:box-border',
                '[&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5',
                '[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full',
                '[&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-bg-primary',
                isWarning
                  ? '[&::-webkit-slider-thumb]:bg-bg-warning-solid'
                  : '[&::-webkit-slider-thumb]:bg-bg-brand-solid',
                '[&::-webkit-slider-thumb]:shadow-[0_0_0_1px_var(--color-border-brand)]',
                '[&::-moz-range-track]:h-2 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:border-0 [&::-moz-range-track]:bg-transparent',
                '[&::-moz-range-thumb]:box-border [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5',
                '[&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-[3px] [&::-moz-range-thumb]:border-bg-primary',
                isWarning
                  ? '[&::-moz-range-thumb]:bg-bg-warning-solid'
                  : '[&::-moz-range-thumb]:bg-bg-brand-solid',
              ].join(' ')}
            />
            <div className="mt-2 flex justify-between text-body-sm tabular-nums text-fg-tertiary">
              <span>{TRAVEL_MIN} km</span>
              <span>{TRAVEL_MAX} km</span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-body-sm font-medium text-fg-primary">Quick select</p>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Common travel distances"
            >
              {TRAVEL_PRESETS.map((km) => {
                const selected = travelDistance === km;
                return (
                  <button
                    key={km}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setTravel(km)}
                    className={[
                      'inline-flex cursor-pointer items-center rounded-sm border px-3 py-1.5 text-body-sm font-medium tabular-nums',
                      'focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
                      selected
                        ? 'border-border-brand bg-bg-brand-subtle text-fg-brand'
                        : 'border border-border-strong bg-bg-primary text-fg-primary hover:border-border-brand hover:bg-bg-brand-subtle hover:text-fg-brand',
                    ].join(' ')}
                  >
                    {km} km
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {travelError ? (
          <p className="mt-2 text-body-sm text-fg-error" role="alert">{travelError}</p>
        ) : (
          <p
            id="travel-radius-hint"
            className={`mt-2 text-body-sm ${travelWarning || isWarning ? 'text-fg-warning' : 'text-fg-secondary'}`}
            role="status"
          >
            {travelWarning || travelHint(travelDistance)}
          </p>
        )}
      </div>
    </div>
  );
};

LocationTravelSection.propTypes = {
  availability: PropTypes.object.isRequired,
  updateAvailability: PropTypes.func.isRequired,
  errors: PropTypes.object.isRequired,
  setErrors: PropTypes.func.isRequired,
  touched: PropTypes.object,
  validationState: PropTypes.object,
  onSuburbChange: PropTypes.func,
  onTravelDistanceChange: PropTypes.func,
};

export default React.memo(LocationTravelSection);
