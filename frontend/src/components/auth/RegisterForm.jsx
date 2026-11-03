import { useEffect, useState } from 'react';
import { AlertCircle, Check, User } from 'lucide-react';
import { Button } from '../ui/button/button';
import { Checkbox } from '../ui/checkbox';
import { EmailField, PasswordField, PhoneNumberField, TextField, phoneFieldError, toE164 } from '../ui/fields';

const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

const passwordRequirements = [
  { id: 'length', label: 'At least 8 characters', test: (password) => password.length >= 8 },
  { id: 'lowercase', label: 'One lowercase letter', test: (password) => /[a-z]/.test(password) },
  { id: 'uppercase', label: 'One uppercase letter', test: (password) => /[A-Z]/.test(password) },
  { id: 'number', label: 'One number', test: (password) => /\d/.test(password) },
  { id: 'special', label: 'One of @ $ ! % * ? &', test: (password) => /[@$!%*?&]/.test(password) && /^[A-Za-z\d@$!%*?&]+$/.test(password) },
];

const validateEmail = (email) => /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email);
const validateName = (name) => name.trim().length >= 2 && /^[a-zA-Z\s'-]+$/.test(name.trim());

const RegisterForm = ({
  onSubmit,
  loading = false,
  loadingMessage = 'Creating your account...',
  termsAccepted,
  onTermsChange,
  termsError,
  setTermsError,
  error,
}) => {
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    country: 'AU',
    password: '',
    confirmPassword: '',
  });
  const [validationErrors, setValidationErrors] = useState({});
  useEffect(() => {
    if (error && /phone|country/i.test(error)) {
      setValidationErrors((current) => ({ ...current, phone: error }));
    }
  }, [error]);

  const setField = (name, value) => {
    setFormData((current) => ({ ...current, [name]: value }));
    setValidationErrors((current) => ({ ...current, [name]: undefined }));
  };

  const validate = () => {
    const errors = {};
    if (!formData.firstName.trim()) errors.firstName = 'First name is required';
    else if (!validateName(formData.firstName)) errors.firstName = 'Please enter a valid first name';
    if (!formData.lastName.trim()) errors.lastName = 'Last name is required';
    else if (!validateName(formData.lastName)) errors.lastName = 'Please enter a valid last name';
    if (!formData.email.trim()) errors.email = 'Email address is required';
    else if (!validateEmail(formData.email)) errors.email = 'Please enter a valid email address';
    const phoneError = phoneFieldError(formData.country, formData.phone);
    if (phoneError) errors.phone = phoneError;
    if (!formData.password) errors.password = 'Password is required';
    else if (!PASSWORD_PATTERN.test(formData.password)) errors.password = 'Use at least 8 characters, with an uppercase letter, a lowercase letter, a number, and one of @ $ ! % * ? &.';
    if (!formData.confirmPassword) errors.confirmPassword = 'Please confirm your password';
    else if (formData.confirmPassword !== formData.password) errors.confirmPassword = 'Passwords do not match';
    if (!termsAccepted) {
      errors.terms = 'You must agree to the Terms and Conditions';
      if (setTermsError) setTermsError(errors.terms);
    }
    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validate()) return;
    const phone = toE164(formData.country, formData.phone);
    await onSubmit({
      firstName: formData.firstName,
      lastName: formData.lastName,
      email: formData.email,
      phone,
      phoneCountry: formData.country,
      password: formData.password,
      termsAndConditionsAccepted: termsAccepted,
    });
  };

  const showRequirements = formData.password.length > 0;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex w-full flex-col gap-5" aria-label="Create account form">
      {error ? (
        <div className="flex items-start gap-2 rounded-sm border border-border-error bg-bg-error-subtle p-3" role="alert">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-fg-error" aria-hidden="true" />
          <p className="text-body-sm text-fg-primary">{error}</p>
        </div>
      ) : null}

      <TextField
        label="First name"
        required
        name="firstName"
        autoComplete="given-name"
        error={validationErrors.firstName}
        value={formData.firstName}
        onChange={(event) => setField('firstName', event.target.value)}
        placeholder="First name"
        disabled={loading}
        leadingIcon={<User />}
      />

      <TextField
        label="Last name"
        required
        name="lastName"
        autoComplete="family-name"
        error={validationErrors.lastName}
        value={formData.lastName}
        onChange={(event) => setField('lastName', event.target.value)}
        placeholder="Last name"
        disabled={loading}
        leadingIcon={<User />}
      />

      <EmailField
        label="Email"
        required
        name="email"
        error={validationErrors.email}
        value={formData.email}
        onChange={(event) => setField('email', event.target.value)}
        disabled={loading}
      />

      <PhoneNumberField
        label="Phone"
        required
        error={validationErrors.phone}
        country={formData.country}
        value={formData.phone}
        disabled={loading}
        onCountryChange={(country) => {
          setFormData((current) => ({ ...current, country }));
          setValidationErrors((current) => ({
            ...current,
            phone: current.phone || formData.phone.trim()
              ? phoneFieldError(country, formData.phone) || undefined
              : undefined,
          }));
        }}
        onValueChange={(phone) => {
          setFormData((current) => ({ ...current, phone }));
          setValidationErrors((current) => (
            current.phone
              ? { ...current, phone: phoneFieldError(formData.country, phone) || undefined }
              : current
          ));
        }}
        onBlur={() => {
          if (!formData.phone.trim()) return;
          setValidationErrors((current) => ({
            ...current,
            phone: phoneFieldError(formData.country, formData.phone) || undefined,
          }));
        }}
      />

      <PasswordField
        label="Password"
        required
        name="password"
        autoComplete="new-password"
        error={validationErrors.password}
        value={formData.password}
        onChange={(event) => setField('password', event.target.value)}
        placeholder="Create a password"
        disabled={loading}
      />

      {showRequirements ? (
        <ul className="flex flex-col gap-1" aria-label="Password requirements">
          {passwordRequirements.map((requirement) => {
            const met = requirement.test(formData.password);
            return (
              <li key={requirement.id} className={met ? 'flex items-center gap-2 text-body-sm text-fg-success' : 'flex items-center gap-2 text-body-sm text-fg-secondary'}>
                <Check className="size-4 shrink-0" aria-hidden="true" />
                <span>{requirement.label}</span>
              </li>
            );
          })}
        </ul>
      ) : null}

      <PasswordField
        label="Confirm password"
        required
        name="confirmPassword"
        autoComplete="new-password"
        error={validationErrors.confirmPassword}
        value={formData.confirmPassword}
        onChange={(event) => setField('confirmPassword', event.target.value)}
        placeholder="Repeat your password"
        disabled={loading}
      />

      <div className="flex flex-col gap-2">
        <div className="flex items-start gap-2">
          <Checkbox
            checked={termsAccepted}
            onCheckedChange={(checked) => {
              onTermsChange(checked === true);
              if (setTermsError) setTermsError('');
              setValidationErrors((current) => ({ ...current, terms: undefined }));
            }}
            disabled={loading}
            aria-label="Agree to the Terms and Conditions"
            className="mt-0.5 cursor-pointer"
          />
          <p className="text-body-sm text-fg-primary">
            I agree to the{' '}
            <a
              href="/terms-and-conditions"
              target="_blank"
              rel="noopener noreferrer"
              className="cursor-pointer font-medium text-fg-brand hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
            >
              Terms and Conditions
            </a>
          </p>
        </div>
        {(termsError || validationErrors.terms) ? (
          <p className="text-body-sm text-fg-error" role="alert">{termsError || validationErrors.terms}</p>
        ) : null}
      </div>

      <Button type="submit" size="lg" className="w-full cursor-pointer" loading={loading} disabled={loading}>
        {loading ? loadingMessage : 'Create account'}
      </Button>
    </form>
  );
};

export default RegisterForm;
