import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString } from 'libphonenumber-js';
import { ChevronDown } from 'lucide-react';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import { actionClass, DetailHeader } from '../../../components/admin/RecordCard';
import api from '../../../api/axios';

const fieldClass =
  'h-10 w-full rounded-sm border-0 bg-bg-secondary text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]';

const inputClass = `${fieldClass} px-3 placeholder:text-fg-tertiary`;

const roleSelectClass = `${fieldClass} cursor-pointer appearance-none pl-3 pr-10`;

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

const flagFor = (iso) => iso
  .toUpperCase()
  .replace(/./g, (char) => String.fromCodePoint(127397 + char.charCodeAt(0)));

const COUNTRIES = getCountries()
  .map((iso) => ({
    iso,
    flag: flagFor(iso),
    name: regionNames.of(iso) || iso,
    code: getCountryCallingCode(iso)
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

const toE164 = (country, value) => {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const parsed = parsePhoneNumberFromString(trimmed, country);
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
};

const errorMessage = (error) =>
  error?.response?.data?.message ||
  error?.response?.data?.error?.message ||
  'The account could not be created.';

const Field = ({ id, label, children, hint }) => (
  <div className="flex flex-col gap-1">
    <label htmlFor={id} className="text-body-sm text-fg-secondary">{label}</label>
    {children}
    {hint ? <p className="text-body-sm text-fg-tertiary">{hint}</p> : null}
  </div>
);

const CountrySelect = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const selected = COUNTRIES.find((country) => country.iso === value) || COUNTRIES[0];

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative w-[7.75rem] shrink-0">
      <button
        type="button"
        aria-label="Country"
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex h-10 w-full cursor-pointer items-center gap-1 rounded-sm bg-bg-secondary pl-2 pr-1.5 text-body-sm text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
        onClick={() => setOpen((current) => !current)}
      >
        <span className="min-w-0 flex-1 truncate text-left tabular-nums">{selected.flag} +{selected.code}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-fg-tertiary" aria-hidden="true" />
      </button>
      {open ? (
        <ul
          role="listbox"
          aria-label="Country"
          className="absolute left-0 top-11 z-20 max-h-60 w-72 overflow-y-auto rounded-sm border border-border-default bg-bg-elevated py-1"
        >
          {COUNTRIES.map((country) => {
            const active = country.iso === selected.iso;
            return (
              <li key={country.iso} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={active
                    ? 'flex w-full cursor-pointer items-center gap-2 bg-bg-brand-subtle px-3 py-2 text-left text-body-sm text-fg-brand'
                    : 'flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-body-sm text-fg-primary hover:bg-bg-secondary'}
                  onClick={() => {
                    onChange(country.iso);
                    setOpen(false);
                  }}
                >
                  <span aria-hidden="true">{country.flag}</span>
                  <span className="min-w-0 flex-1 truncate">{country.name}</span>
                  <span className="shrink-0 tabular-nums text-fg-secondary">+{country.code}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
};

const AddUser = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    country: 'AU',
    password: '',
    confirmPassword: '',
    role: '',
    isVerified: true
  });
  const [formError, setFormError] = useState('');
  const [phoneError, setPhoneError] = useState('');

  useEffect(() => {
    document.title = 'Add user | Admin';
  }, []);

  const rolesQuery = useQuery({
    queryKey: ['admin-users', 'role-options'],
    queryFn: async () => {
      const response = await api.get('/admin/users', { params: { limit: 1 } });
      return response.data?.filters?.roles || [];
    }
  });

  const roles = rolesQuery.data || [];

  const setField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFormError('');
  };

  const mutation = useMutation({
    mutationFn: async (body) => {
      const response = await api.post('/admin/users', body);
      return response.data.data;
    },
    onSuccess: (account) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      navigate(`/admin/users/${account.id}`);
    }
  });

  const submit = (event) => {
    event.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setFormError('Enter a first name and a last name.');
      return;
    }
    if (!form.email.trim()) {
      setFormError('Enter an email address.');
      return;
    }
    if (!form.role) {
      setFormError('Choose a role.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setFormError('The passwords do not match.');
      return;
    }
    const phone = toE164(form.country, form.phone);
    if (phone === null) {
      setPhoneError('Enter a valid phone number for the selected country.');
      return;
    }
    setPhoneError('');
    mutation.mutate({
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim(),
      ...(phone ? { phone } : {}),
      password: form.password,
      role: form.role,
      isVerified: form.isVerified
    });
  };

  const failed = formError || (mutation.isError ? errorMessage(mutation.error) : '');

  return (
    <AdminPage>
      <AdminBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
          { label: 'All users', onClick: () => navigate('/admin/users') },
          { label: 'Add user' }
        ]}
      />
      <DetailHeader
        title="Add user"
        description="Create an account and assign one of the roles stored on the user record."
      />

      <form onSubmit={submit} className="rounded-sm border border-border-default bg-bg-elevated p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="add-user-first-name" label="First name">
            <input
              id="add-user-first-name"
              value={form.firstName}
              onChange={(event) => setField('firstName', event.target.value)}
              autoComplete="given-name"
              className={inputClass}
              required
            />
          </Field>
          <Field id="add-user-last-name" label="Last name">
            <input
              id="add-user-last-name"
              value={form.lastName}
              onChange={(event) => setField('lastName', event.target.value)}
              autoComplete="family-name"
              className={inputClass}
              required
            />
          </Field>
          <Field id="add-user-email" label="Email">
            <input
              id="add-user-email"
              type="email"
              value={form.email}
              onChange={(event) => setField('email', event.target.value)}
              autoComplete="off"
              className={inputClass}
              required
            />
          </Field>
          <div className="flex flex-col gap-1">
            <div className="flex items-baseline gap-2">
              <label htmlFor="add-user-phone" className="text-body-sm text-fg-secondary">Phone</label>
              <span className="text-body-sm text-fg-tertiary">(Optional)</span>
            </div>
            <div className="flex gap-2">
              <CountrySelect
                value={form.country}
                onChange={(country) => {
                  setField('country', country);
                  setPhoneError('');
                }}
              />
              <input
                id="add-user-phone"
                type="tel"
                value={form.phone}
                onChange={(event) => {
                  setField('phone', event.target.value);
                  setPhoneError('');
                }}
                autoComplete="tel-national"
                placeholder="Phone number"
                className={`${inputClass} min-w-0 flex-1 tabular-nums`}
              />
            </div>
            {phoneError ? <p className="text-body-sm text-fg-error" role="alert">{phoneError}</p> : null}
          </div>
          <Field
            id="add-user-password"
            label="Password"
            hint="At least 8 characters, with an uppercase letter, a lowercase letter, a number, and one of @ $ ! % * ? &."
          >
            <input
              id="add-user-password"
              type="password"
              value={form.password}
              onChange={(event) => setField('password', event.target.value)}
              autoComplete="new-password"
              className={inputClass}
              required
            />
          </Field>
          <Field id="add-user-confirm" label="Confirm password">
            <input
              id="add-user-confirm"
              type="password"
              value={form.confirmPassword}
              onChange={(event) => setField('confirmPassword', event.target.value)}
              autoComplete="new-password"
              className={inputClass}
              required
            />
          </Field>
          <Field id="add-user-role" label="Role">
            <div className="relative">
              <select
                id="add-user-role"
                className={roleSelectClass}
                value={form.role}
                onChange={(event) => setField('role', event.target.value)}
                disabled={rolesQuery.isLoading}
                required
              >
                <option value="">{rolesQuery.isLoading ? 'Loading roles' : 'Select a role'}</option>
                {roles.map((role) => (
                  <option key={role.value} value={role.value}>{role.label}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary" aria-hidden="true" />
            </div>
          </Field>
          <div className="flex flex-col gap-1">
            <span className="text-body-sm text-fg-secondary">Verified</span>
            <label htmlFor="add-user-verified" className="flex min-h-10 cursor-pointer items-center gap-3">
              <input
                id="add-user-verified"
                type="checkbox"
                checked={form.isVerified}
                onChange={(event) => setField('isVerified', event.target.checked)}
                className="h-4 w-4 shrink-0 cursor-pointer accent-fg-brand"
              />
              <span className="text-body-sm text-fg-secondary">This person can sign in without a verification email.</span>
            </label>
          </div>
        </div>

        {rolesQuery.isError ? (
          <p className="mt-4 text-body-sm text-fg-error" role="alert">The roles could not be loaded. Refresh the page and try again.</p>
        ) : null}
        {failed ? (
          <p className="mt-4 text-body-sm text-fg-error" role="alert">{failed}</p>
        ) : null}

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button type="button" className={actionClass} onClick={() => navigate('/admin/users')}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending || rolesQuery.isLoading}
            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-sm bg-bg-brand-solid px-3 text-body-sm font-medium text-fg-on-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:bg-bg-elevated disabled:text-fg-disabled"
          >
            {mutation.isPending ? 'Creating…' : 'Create account'}
          </button>
        </div>
      </form>
    </AdminPage>
  );
};

export default AddUser;
