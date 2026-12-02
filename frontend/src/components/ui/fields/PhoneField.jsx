import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString } from 'libphonenumber-js';
import { ChevronDown } from 'lucide-react';
import { Field } from '../field';
import { Input } from '../input/input';

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

const COUNTRIES = getCountries()
  .map((iso) => ({
    iso,
    name: regionNames.of(iso) || iso,
    code: getCountryCallingCode(iso),
  }))
  .sort((left, right) => left.name.localeCompare(right.name));

export const toE164 = (country, value) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  const parsed = parsePhoneNumberFromString(trimmed, country);
  if (!parsed || !parsed.isValid()) return null;
  if (country && parsed.country && parsed.country !== country) return null;
  return parsed.number;
};

/** Split a stored reference phone into the country and the national number the field edits. */
export function splitStoredPhone(phone, phoneCountry) {
  const raw = String(phone || '').trim();
  if (raw.startsWith('+')) {
    const parsed = parsePhoneNumberFromString(raw);
    if (parsed?.country) {
      return { country: phoneCountry || parsed.country, national: parsed.nationalNumber || '' };
    }
  }
  return { country: phoneCountry || 'AU', national: raw };
}

export const phoneFieldError = (country, value) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return 'Phone number is required';
  if (toE164(country, trimmed) === null) {
    const name = regionNames.of(country) || country;
    return `Enter a valid phone number for ${name}.`;
  }
  return '';
};

function CountrySelect({ value, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [menuStyle, setMenuStyle] = useState(null);
  const rootRef = useRef(null);
  const menuRef = useRef(null);
  const selected = COUNTRIES.find((country) => country.iso === value) || COUNTRIES.find((country) => country.iso === 'AU');

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return COUNTRIES;
    return COUNTRIES.filter((country) => (
      country.name.toLowerCase().includes(needle)
      || country.iso.toLowerCase().includes(needle)
      || country.code.includes(needle.replace(/^\+/, ''))
    ));
  }, [query]);

  useEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      setMenuStyle({ top: rect.bottom + 8, left: rect.left });
    };
    const onPointer = (event) => {
      const target = event.target;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    place();
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-label={`Country, ${selected.name}, +${selected.code}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        className="inline-flex h-8 cursor-pointer items-center gap-1 border-r border-border-strong pr-3 text-body-sm text-fg-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:text-fg-disabled"
        onClick={() => setOpen((current) => !current)}
      >
        <span className="tabular-nums">{selected.iso} +{selected.code}</span>
        <ChevronDown className="size-4 text-fg-secondary" aria-hidden="true" />
      </button>
      {open && menuStyle ? createPortal(
        <div
          ref={menuRef}
          style={{ top: menuStyle.top, left: menuStyle.left }}
          className="fixed z-[1200] w-72 rounded-sm border border-border-default bg-bg-primary p-2 shadow-sm"
        >
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search countries"
            aria-label="Search countries"
            className="mb-2 h-10 w-full rounded-sm border border-border-default bg-bg-secondary px-3 text-body-sm text-fg-primary outline-none placeholder:text-fg-tertiary transition-colors hover:border-border-strong focus-visible:border-border-brand focus-visible:bg-bg-primary focus-visible:shadow-none"
          />
          <ul role="listbox" aria-label="Country" className="max-h-60 overflow-y-auto">
            {matches.length === 0 ? (
              <li className="px-3 py-2 text-body-sm text-fg-secondary">No countries match.</li>
            ) : matches.map((country) => {
              const active = country.iso === selected.iso;
              return (
                <li key={country.iso} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={active
                      ? 'flex w-full cursor-pointer items-center gap-2 rounded-sm border border-border-brand bg-bg-brand-subtle px-3 py-2 text-left text-body-sm text-fg-brand'
                      : 'flex w-full cursor-pointer items-center gap-2 rounded-sm border border-transparent px-3 py-2 text-left text-body-sm text-fg-primary hover:bg-bg-secondary'}
                    onClick={() => {
                      onChange(country.iso);
                      setOpen(false);
                      setQuery('');
                    }}
                  >
                    <span className="w-8 shrink-0 tabular-nums text-fg-secondary">{country.iso}</span>
                    <span className="min-w-0 flex-1 truncate">{country.name}</span>
                    <span className="shrink-0 tabular-nums text-fg-secondary">+{country.code}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}

export function PhoneField({
  id,
  country = 'AU',
  value,
  onCountryChange,
  onValueChange,
  disabled,
  error,
  onBlur,
  required,
  className,
  size = 'lg',
  /** When true, country stays fixed (e.g. Australian-only emergency contact). */
  lockCountry = false,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
}) {
  return (
    <Input
      id={id}
      name="phone"
      type="tel"
      inputMode="tel"
      autoComplete="tel-national"
      value={value}
      onChange={(event) => onValueChange(event.target.value)}
      onBlur={onBlur}
      placeholder={country === 'AU' ? '412 345 678' : 'Phone number'}
      disabled={disabled}
      required={required}
      error={Boolean(error)}
      aria-describedby={ariaDescribedBy}
      aria-invalid={ariaInvalid}
      size={size}
      className={className}
      leadingAddon={(
        <CountrySelect
          value={country}
          onChange={onCountryChange}
          disabled={disabled || lockCountry}
        />
      )}
    />
  );
}

export function PhoneNumberField({
  label = 'Phone number',
  error,
  required = true,
  className,
  controlClassName,
  disabled,
  ...phoneProps
}) {
  return (
    <Field className={className} label={label} required={required} error={error} disabled={disabled}>
      <PhoneField disabled={disabled} error={error} className={controlClassName} {...phoneProps} />
    </Field>
  );
}
