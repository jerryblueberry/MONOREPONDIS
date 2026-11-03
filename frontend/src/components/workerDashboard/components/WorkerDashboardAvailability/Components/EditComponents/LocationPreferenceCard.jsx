import React, { useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { MapPin } from 'lucide-react';
import suburbs from '../../../../../../data/wa_suburbs.json';
import { TextField } from '../../../../../ui/fields';

const LocationPreferenceCard = ({
  suburb,
  onSuburbChange,
  kmWillingToTravel,
  onKmChange,
  errors = {},
  disabled = false,
  showHeading = true,
}) => {
  const [open, setOpen] = useState(false);
  const [matches, setMatches] = useState([]);
  const rootRef = useRef(null);

  const search = useCallback((value) => {
    const query = value.trim().toLowerCase();
    if (!query) return [];
    const found = [];
    for (let index = 0; index < suburbs.length && found.length < 8; index += 1) {
      const item = suburbs[index];
      const place = item.place_name.toLowerCase();
      const state = item.state_name.toLowerCase();
      const postcode = String(item.postcode);
      if (place.includes(query) || state.includes(query) || postcode.includes(query)) {
        found.push(item);
      }
    }
    return found;
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setMatches(search(suburb)), 200);
    return () => clearTimeout(timer);
  }, [suburb, search]);

  useEffect(() => {
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  return (
    <section className="flex flex-col gap-4" aria-label="Location">
      {showHeading ? (
        <h2 className="text-body-md font-medium text-fg-primary">Location</h2>
      ) : null}
      <div className="flex flex-col gap-4">
        <div ref={rootRef} className="relative min-w-0 flex-1">
          <TextField
            label="Suburb"
            required
            value={suburb}
            disabled={disabled}
            error={errors.suburb || undefined}
            placeholder="Search suburb, city or postcode"
            autoComplete="off"
            leadingIcon={<MapPin />}
            onChange={(event) => {
              onSuburbChange(event.target.value);
              setOpen(true);
            }}
            onFocus={() => {
              if (suburb.trim()) setOpen(true);
            }}
          />
          {open && suburb.trim() ? (
            <ul className="mt-1 max-h-60 overflow-y-auto rounded-sm border border-border-default bg-bg-elevated py-1">
              {matches.length > 0 ? matches.map((item) => {
                const label = `${item.place_name}, ${item.postcode}`;
                return (
                  <li key={`${item.place_name}-${item.postcode}`}>
                    <button
                      type="button"
                      className="flex w-full cursor-pointer items-baseline justify-between gap-3 px-3 py-2 text-left hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                      onClick={() => {
                        onSuburbChange(label);
                        setOpen(false);
                      }}
                    >
                      <span className="text-body-md text-fg-primary">{item.place_name}</span>
                      <span className="shrink-0 text-body-sm text-fg-secondary">{item.postcode}</span>
                    </button>
                  </li>
                );
              }) : (
                <li className="px-3 py-2 text-body-sm text-fg-secondary">No matches. You can keep the suburb you typed.</li>
              )}
            </ul>
          ) : null}
        </div>
        <div className="w-full">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-body-sm text-fg-secondary">Travel radius</span>
            <span className="text-body-md tabular-nums text-fg-primary">{kmWillingToTravel} km</span>
          </div>
          <input
            type="range"
            min={1}
            max={100}
            step={1}
            value={kmWillingToTravel}
            disabled={disabled}
            aria-label="Travel radius in kilometres"
            onChange={(event) => onKmChange(event, Number(event.target.value))}
            className="mt-3 h-2 w-full cursor-pointer accent-[var(--bg-brand-solid)] disabled:cursor-not-allowed"
          />
          <div className="mt-1 flex justify-between text-body-sm text-fg-secondary">
            <span>1 km</span>
            <span>100 km</span>
          </div>
          {errors.km ? <p className="mt-1 text-body-sm text-fg-error">{errors.km}</p> : null}
        </div>
      </div>
    </section>
  );
};

LocationPreferenceCard.propTypes = {
  suburb: PropTypes.string.isRequired,
  onSuburbChange: PropTypes.func.isRequired,
  kmWillingToTravel: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  onKmChange: PropTypes.func.isRequired,
  errors: PropTypes.shape({
    suburb: PropTypes.string,
    km: PropTypes.string,
  }),
  disabled: PropTypes.bool,
  showHeading: PropTypes.bool,
};

export default LocationPreferenceCard;
