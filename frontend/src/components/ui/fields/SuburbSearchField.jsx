import { useCallback, useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import suburbs from '../../../data/wa_suburbs.json';
import { TextField } from './TextField';

/**
 * WA suburb / postcode typeahead — same data source as worker availability onboarding.
 * Call onSelect with the chosen label (e.g. "Perth, 6000") or keep free-text via value/onChange.
 */
export function SuburbSearchField({
  label = 'Suburb or postcode',
  value = '',
  onChange,
  onSelect,
  error,
  disabled = false,
  required = false,
  placeholder = 'Search suburb, city or postcode',
  className,
  inputClassName = 'bg-bg-secondary',
  maxResults = 8,
}) {
  const [open, setOpen] = useState(false);
  const [matches, setMatches] = useState([]);
  const rootRef = useRef(null);

  const search = useCallback(
    (queryValue) => {
      const query = String(queryValue || '').trim().toLowerCase();
      if (!query) return [];
      const found = [];
      for (let index = 0; index < suburbs.length && found.length < maxResults; index += 1) {
        const item = suburbs[index];
        const place = item.place_name.toLowerCase();
        const state = item.state_name.toLowerCase();
        const postcode = String(item.postcode);
        if (place.includes(query) || state.includes(query) || postcode.includes(query)) {
          found.push(item);
        }
      }
      return found;
    },
    [maxResults],
  );

  useEffect(() => {
    const timer = setTimeout(() => setMatches(search(value)), 200);
    return () => clearTimeout(timer);
  }, [value, search]);

  useEffect(() => {
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  const pick = (item) => {
    const labelText = `${item.place_name}, ${item.postcode}`;
    if (onSelect) onSelect(labelText, item);
    else onChange?.(labelText);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className || ''}`}>
      <TextField
        label={label}
        required={required}
        value={value}
        disabled={disabled}
        error={error}
        placeholder={placeholder}
        autoComplete="off"
        leadingIcon={<MapPin />}
        inputClassName={inputClassName}
        onChange={(event) => {
          onChange?.(event.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          if (String(value || '').trim()) setOpen(true);
        }}
      />
      {open && String(value || '').trim() ? (
        <ul
          className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-sm border border-border-default bg-bg-elevated py-1 shadow-sm"
          role="listbox"
          aria-label="Suburb matches"
        >
          {matches.length > 0 ? (
            matches.map((item) => (
              <li key={`${item.place_name}-${item.postcode}`} role="option">
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-baseline justify-between gap-3 px-3 py-2 text-left hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                  onClick={() => pick(item)}
                >
                  <span className="min-w-0">
                    <span className="block text-body-md text-fg-primary">{item.place_name}</span>
                    <span className="block text-body-sm text-fg-secondary">{item.state_name}</span>
                  </span>
                  <span className="shrink-0 text-body-sm tabular-nums text-fg-secondary">
                    {item.postcode}
                  </span>
                </button>
              </li>
            ))
          ) : (
            <li className="px-3 py-2 text-body-sm text-fg-secondary">
              No matches. Keep what you typed, or search another suburb.
            </li>
          )}
        </ul>
      ) : null}
    </div>
  );
}

export default SuburbSearchField;
